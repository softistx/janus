/** Who an access token belongs to, for the API that accepts the tokens. */

import type { OAuthBound, OAuthTokenActor } from '../store/types';
import { resolveAccessToken } from './access';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { boundOf } from './bound';
import { subjectTypeOf } from './client-subject';
import { type OAuthRefusal, resourceProofJkt } from './dpop/resource';
import type { ServerContext } from './options';

export type { OAuthRefusal } from './dpop/resource';

/** What every valid token answers, whoever it is about. */
interface OAuthPrincipalBase {
	readonly clientId: string;
	/** The client's name, read on each call; `null` when the client is no longer stored. */
	readonly clientName: string | null;
	readonly grantId: string;
	readonly scopes: readonly string[];
	/**
	 * The authorization details (RFC 9396) the token holds that the grant still
	 * allows, read on each call; `[]` for none. A token may hold details and no
	 * scope: enforce each detail it names (its amount, account…), the server
	 * only keeps them standing.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/**
	 * The object the user bound the grant to at consent (`approve`'s `bound`),
	 * read from the grant on each call; `null` for a grant bound to none. The
	 * server never enforces it: pin the request to it.
	 */
	readonly bound: OAuthBound | null;
	/**
	 * The thumbprint of the DPoP key the token is bound to (RFC 9449), whose
	 * proof this call verified; `null` for a plain bearer token.
	 */
	readonly jkt: string | null;
}

/** A token a user's consent opened: the user is `userId`. */
export interface OAuthUserPrincipal extends OAuthPrincipalBase {
	/** Absent for a user's token (the only one `authenticate` answers without `clientCredentials: true`). */
	readonly subjectType?: 'user';
	readonly userId: string;
	/**
	 * Who acts for the user (RFC 8693 delegation), read from the stored token:
	 * absent for a token the user's own client holds. The user is still
	 * `userId`; audit and authorise the actor too.
	 */
	readonly actor?: OAuthTokenActor;
}

/**
 * A client-only token (the `client_credentials` grant, RFC 6749 §4.4): the
 * client acts for itself, there is no user and no `userId`. Only answered
 * when `authenticate` is called with `clientCredentials: true`.
 */
export interface OAuthClientPrincipal extends OAuthPrincipalBase {
	readonly subjectType: 'client';
}

/** What a valid token answers: narrow on `subjectType` (`'client'` has no `userId`). */
export type OAuthPrincipal = OAuthUserPrincipal | OAuthClientPrincipal;

export interface OAuthAuthenticateOptions {
	/** The resource this API is: a token for another resource is refused. */
	readonly resource: string;
	/**
	 * Opts in to client-only tokens (the `client_credentials` grant): the API
	 * accepts them and the principal may be an {@link OAuthClientPrincipal}.
	 * Default `false`: such a token is refused `invalid_token`, as an API that
	 * only knows users must never take a machine's token for one.
	 */
	readonly clientCredentials?: boolean;
}

/**
 * A request as `authenticate` reads it: a `Request`, or its method, URL and
 * headers (a DPoP proof is checked against them). Behind a proxy, pass `url`
 * as the public URL the client called: the proof's `htu` is compared to the
 * URL as given, minus query and fragment.
 */
export type OAuthAuthenticateInput =
	| Request
	| Headers
	| {
			readonly headers: Headers;
			readonly method?: string;
			readonly url?: string;
	  };

/** The answer of `authenticateRequest`: the principal, or why the request is refused. */
export type OAuthAuthentication =
	| { readonly ok: OAuthPrincipal }
	| { readonly refused: OAuthRefusal };

/** The answer of `authenticateRequest` without `clientCredentials: true`: only a user's principal. */
export type OAuthUserAuthentication =
	| { readonly ok: OAuthUserPrincipal }
	| { readonly refused: OAuthRefusal };

/** The options that opt in to client-only tokens. */
export type OAuthClientAuthenticateOptions = OAuthAuthenticateOptions & {
	readonly clientCredentials: true;
};

const CREDENTIALS = /^(Bearer|DPoP) ([A-Za-z0-9\-._~+/]+=*)$/i;

const refuse = (
	scheme: OAuthRefusal['scheme'],
	error: string,
): { refused: OAuthRefusal } => ({ refused: { scheme, error } });

/**
 * The principal of a request's `Authorization: Bearer` or `Authorization:
 * DPoP` token, or why it is refused (the challenge to answer):
 *
 * - no credentials: `{ scheme: 'Bearer', error: 'invalid_request' }`;
 * - a token that is unknown, lapsed, revoked, for another resource, its user
 *   gone or deactivated, or its grant revoked or allowing none of its scopes
 *   and none of its authorization details
 *   (the grant is looked up on each call; a JWT access token must also carry
 *   a signature of a key still published): `invalid_token`;
 * - a client-only token (`client_credentials`) unless `options.clientCredentials`
 *   is `true`: `invalid_token`;
 * - a DPoP-bound token sent as `Bearer`, or an unbound one as `DPoP`:
 *   `invalid_token` with the `DPoP` scheme;
 * - a bound token with a missing, several or bad proof (`ath`, method, URL,
 *   nonce, replay) or a proof of another key: `invalid_dpop_proof`, or
 *   `use_dpop_nonce` with the `nonce` to send in `DPoP-Nonce`.
 *
 * **A store outage rejects**: answer 503, never 401.
 */
export async function authenticateRequest(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthClientAuthenticateOptions,
): Promise<OAuthAuthentication>;
export async function authenticateRequest(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthAuthenticateOptions,
): Promise<OAuthUserAuthentication>;
export async function authenticateRequest(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthAuthenticateOptions,
): Promise<OAuthAuthentication> {
	if (!ctx.resources.has(options.resource)) {
		throw new TypeError(
			'authenticate: resource is not one of the resources given to createOAuthServer',
		);
	}
	const headers = request instanceof Headers ? request : request.headers;
	const match = CREDENTIALS.exec(headers.get('authorization') ?? '');
	if (match?.[1] === undefined || match[2] === undefined) {
		return refuse('Bearer', 'invalid_request');
	}
	const sent = match[1].toLowerCase() === 'dpop' ? 'DPoP' : 'Bearer';
	const secret = match[2];
	const found = await resolveAccessToken(ctx, secret);
	if (found === null || found.token.resource !== options.resource) {
		return refuse(sent, 'invalid_token');
	}
	const subjectType = subjectTypeOf(found.token);
	if (subjectType === 'client' && options.clientCredentials !== true) {
		return refuse(sent, 'invalid_token');
	}
	const jkt = found.token.jkt ?? null;
	// RFC 9449 §7.1: a bound token is never honoured as a bearer; D9.
	if ((jkt === null) !== (sent === 'Bearer'))
		return refuse('DPoP', 'invalid_token');
	if (jkt !== null) {
		const proof = await resourceProofJkt(
			ctx,
			request instanceof Headers ? { headers: request } : request,
			secret,
		);
		if ('refused' in proof) return proof;
		if (proof.jkt !== jkt) return refuse('DPoP', 'invalid_token');
	}
	const client = await ctx.store.findClient(found.token.clientId);
	const base = {
		clientId: found.token.clientId,
		clientName: client?.name ?? null,
		grantId: found.token.grantId,
		scopes: found.scopes,
		authorizationDetails: structuredClone([...found.authorizationDetails]),
		bound: boundOf(found.grant),
		jkt,
	};
	if (subjectType === 'client') {
		return { ok: { ...base, subjectType: 'client' } };
	}
	return {
		ok: {
			...base,
			userId: found.token.userId,
			...(found.token.actor === undefined
				? {}
				: { actor: { ...found.token.actor } }),
		},
	};
}

/**
 * The principal of a request's `Authorization: Bearer` or `DPoP` token, or
 * `null` for any refusal `authenticateRequest` names. Use
 * `authenticateRequest` to answer the right challenge. **A store outage
 * rejects**: answer 503, never 401.
 */
export async function authenticate(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthClientAuthenticateOptions,
): Promise<OAuthPrincipal | null>;
export async function authenticate(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthAuthenticateOptions,
): Promise<OAuthUserPrincipal | null>;
export async function authenticate(
	ctx: ServerContext,
	request: OAuthAuthenticateInput,
	options: OAuthAuthenticateOptions,
): Promise<OAuthPrincipal | null> {
	const result = await authenticateRequest(ctx, request, options);
	return 'ok' in result ? result.ok : null;
}
