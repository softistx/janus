/**
 * `bearerCaller`: who an API that accepts API keys and OAuth access tokens —
 * an MCP endpoint — is called by, or the refusal to answer instead.
 */

import { StoreFailure } from '@softistx/janus';
import type { ProtectedResource } from '../http/protected-resource';
import type { OAuthPrincipal, OAuthRefusal } from '../server/authenticate';
import type { OAuthAuthorizationDetail } from '../server/authorization-details/types';
import type { OAuthServer } from '../server/create';
import type { OAuthBound, OAuthTokenActor } from '../store/types';

/** The key a request authenticated with, as far as the caller needs: an `@softistx/janus` key fits. */
export interface BearerApiKey {
	readonly id: string;
	readonly name: string;
	/** `null` for an unscoped key, which holds every scope of the resource. */
	readonly scopes: readonly string[] | null;
	readonly bound: OAuthBound | null;
}

/**
 * The slice of an `@softistx/janus` instance the caller reads: `janus()`'s
 * result fits, configured with `apiKeys`. Only its `Authorization: Bearer`
 * key is read; a session is refused.
 */
export interface BearerAccounts {
	authenticate(
		request: Request,
		options: { readonly apiKey: true },
	): Promise<
		| { readonly via: 'session' }
		| {
				readonly via: 'apiKey';
				readonly user: { readonly id: string };
				readonly apiKey: BearerApiKey;
		  }
		| null
	>;
}

/** A service key as far as the caller needs: an `@softistx/janus` key fits. */
export interface BearerServiceKey {
	readonly id: string;
	readonly name: string;
	readonly scopes: readonly string[] | null;
	readonly bound: OAuthBound | null;
	readonly lastUsedAt: Date | null;
	readonly details?: Readonly<Record<string, unknown>>;
}

/**
 * The slice of an `@softistx/janus` instance the caller reads when it takes
 * service keys: `janus()`'s result, configured with `apiKeys.service`.
 */
export interface BearerServiceAccounts {
	authenticate(
		request: Request,
		options: { readonly apiKey: true; readonly service: true },
	): Promise<
		| { readonly via: 'session' }
		| {
				readonly via: 'apiKey';
				readonly user: { readonly id: string };
				readonly apiKey: BearerApiKey;
		  }
		| {
				readonly via: 'serviceKey';
				readonly apiKey: BearerServiceKey;
				readonly scopes: readonly string[];
				readonly bound: OAuthBound;
		  }
		| null
	>;
}

export interface BearerCallerOptions {
	/** The users and their API keys: `janus({ apiKeys })`. */
	readonly accounts: BearerAccounts;
	/** The authorization server whose access tokens are accepted. */
	readonly oauth: Pick<OAuthServer, 'authenticateRequest'>;
	/**
	 * This API, as `protectedResource()` describes it: a token for another
	 * resource is refused, the 401's challenge points at its metadata, and an
	 * unscoped key holds its `scopes`.
	 */
	readonly resource: Pick<
		ProtectedResource,
		'resourceUrl' | 'scopes' | 'challengeHeader' | 'dpop'
	>;
}

/** Who is calling: an API key, or an OAuth grant through its access token. */
export interface BearerCaller {
	readonly kind: 'api-key' | 'oauth';
	/** The key's id, or the grant's: what to count calls by and record in an audit. */
	readonly id: string;
	/** The key's name, or the OAuth client's (its id when the client is no longer stored). */
	readonly name: string;
	/** The user the key or the grant belongs to. */
	readonly userId: string;
	/** What the caller may do: the key's scopes (every scope of the resource for an unscoped key), or the token's that the grant still allows. */
	readonly scopes: readonly string[];
	/** The RFC 9396 authorization details the token holds that the grant still allows; `[]` for an API key and for a token with none. Enforce each one. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/** The one object the key or grant acts in; `null` for none. Pin the request to it. */
	readonly bound: OAuthBound | null;
	/** Who acts for the user when the token was delegated (RFC 8693); absent for a key and for a token held by the user's own client. */
	readonly actor?: OAuthTokenActor;
}

/** The options of a caller that also takes service keys. */
export interface BearerServiceCallerOptions
	extends Omit<BearerCallerOptions, 'accounts'> {
	/** The users and their keys, service keys included: `janus({ apiKeys: { service } })`. */
	readonly accounts: BearerServiceAccounts;
	/** Opts in: a service key is accepted and answers as a {@link ServiceKeyCaller}. */
	readonly serviceKeys: true;
}

/**
 * An object's service key: no user, and it never leaves its `bound` object.
 * Told apart from {@link BearerCaller} by `kind`.
 */
export interface ServiceKeyCaller {
	readonly kind: 'service-key';
	/** The key's id: what to count calls by and record in an audit. */
	readonly id: string;
	readonly name: string;
	/** The key belongs to no user. */
	readonly userId: null;
	/** What the key may do. */
	readonly scopes: readonly string[];
	readonly authorizationDetails: readonly [];
	/** The object that owns the key. Pin the request to it. */
	readonly bound: OAuthBound;
	/** When the key was last used (this call included), `null` when never. */
	readonly lastUsedAt: Date | null;
	/** What the application attached to the key at creation; absent for none. */
	readonly details?: Readonly<Record<string, unknown>>;
}

/** Resolves a request to its caller, or to the `Response` to answer instead. */
export type BearerCallerOf<C = BearerCaller> = (
	request: Request,
) => Promise<C | Response>;

const CREDENTIALS = /^(Bearer|DPoP)\s/i;

const MESSAGES = new Map([
	[
		'invalid_token',
		'The token is unknown, expired, revoked or for another resource.',
	],
	[
		'invalid_dpop_proof',
		'The DPoP proof is missing, invalid or not for this request and token.',
	],
	['use_dpop_nonce', 'Retry with a DPoP proof that carries the DPoP-Nonce.'],
]);

type ChallengeError = NonNullable<
	Parameters<ProtectedResource['challengeHeader']>[0]
>['error'];

/** The 401 of a refused token: the challenge of its scheme, and the nonce to retry with. */
function tokenRefusal(
	resource: BearerCallerOptions['resource'],
	refused: Pick<OAuthRefusal, 'scheme' | 'error'> & {
		nonce?: string;
		description?: string;
	},
): Response {
	// No credentials the scheme could read is a bad token, as it always was.
	const error = (
		refused.error === 'invalid_request' ? 'invalid_token' : refused.error
	) as NonNullable<ChallengeError>;
	const message =
		refused.scheme === 'DPoP' && error === 'invalid_token'
			? "The token is not good for this request: it is unknown, expired, revoked or for another resource, or it is bound to a DPoP key and was not sent as `Authorization: DPoP` with that key's proof (or is not bound and requires none)."
			: (MESSAGES.get(error) ?? '');
	return refusal(401, error, message, {
		'www-authenticate': resource.challengeHeader({
			error,
			scheme: refused.scheme,
			...(refused.description === undefined
				? {}
				: { description: refused.description }),
		}),
		...(refused.nonce === undefined ? {} : { 'dpop-nonce': refused.nonce }),
	});
}

/** A refusal: a JSON body, in English, that an MCP client shows as it is. */
function refusal(
	status: number,
	error: string,
	message: string,
	headers: Record<string, string>,
): Response {
	return new Response(JSON.stringify({ error, message }), {
		status,
		headers: {
			'content-type': 'application/json',
			'cache-control': 'no-store',
			...headers,
		},
	});
}

const oauthCaller = (principal: OAuthPrincipal): BearerCaller => ({
	kind: 'oauth',
	id: principal.grantId,
	name: principal.clientName ?? principal.clientId,
	userId: principal.userId,
	scopes: [...principal.scopes],
	authorizationDetails: structuredClone([...principal.authorizationDetails]),
	bound: principal.bound,
	...(principal.actor === undefined ? {} : { actor: principal.actor }),
});

/**
 * Who a request's `Authorization: Bearer` (or `DPoP`) credential is: an API key of
 * `accounts`, or an access token `oauth` issued for `resource`.
 *
 * ```ts
 * const callerOf = bearerCaller({ accounts: auth, oauth: server, resource: mcp });
 * const caller = await callerOf(request);
 * if (caller instanceof Response) return caller;
 * // caller.kind, caller.id, caller.userId, caller.scopes, caller.bound
 * ```
 *
 * The refusals, each a JSON `{ error, message }`:
 *
 * - **401 `unauthenticated`**, with the challenge (`WWW-Authenticate: Bearer
 *   resource_metadata="…", scope="…"`), when no bearer is sent, or the bearer
 *   is a session: sessions are not accepted here;
 * - **401 `invalid_token`**, with the challenge and `error="invalid_token"`,
 *   for a bearer that is no standing key and no good access token for this
 *   resource;
 * - **401 `invalid_token`, `invalid_dpop_proof` or `use_dpop_nonce`**, with a
 *   `DPoP algs="…"` challenge (and `DPoP-Nonce` for the last), for a
 *   DPoP-bound token (`Authorization: DPoP`, plus its `DPoP` proof) that is
 *   sent as a bearer or with a missing, bad or foreign proof, and for a plain
 *   bearer token when the resource requires DPoP;
 * - **503 `unavailable`**, with `Retry-After: 5`, when a store throws
 *   `StoreFailure`: an outage is never a 401.
 *
 * Any other error rejects.
 */
export function bearerCaller(options: BearerCallerOptions): BearerCallerOf;
export function bearerCaller(
	options: BearerServiceCallerOptions,
): BearerCallerOf<BearerCaller | ServiceKeyCaller>;
export function bearerCaller(
	options: BearerCallerOptions | BearerServiceCallerOptions,
): BearerCallerOf<BearerCaller | ServiceKeyCaller> {
	const { oauth, resource } = options;
	const accounts: BearerServiceAccounts | BearerAccounts = options.accounts;
	const service = 'serviceKeys' in options && options.serviceKeys === true;
	const unauthenticated = () =>
		refusal(
			401,
			'unauthenticated',
			'Send an API key or an OAuth access token as `Authorization: Bearer <token>`. Sessions are not accepted here.',
			{ 'www-authenticate': resource.challengeHeader() },
		);

	async function resolve(
		request: Request,
	): Promise<BearerCaller | ServiceKeyCaller | Response> {
		const principal = service
			? await (accounts as BearerServiceAccounts).authenticate(request, {
					apiKey: true,
					service: true,
				})
			: await (accounts as BearerAccounts).authenticate(request, {
					apiKey: true,
				});
		if (principal?.via === 'serviceKey') {
			const { apiKey } = principal;
			return {
				kind: 'service-key',
				id: apiKey.id,
				name: apiKey.name,
				userId: null,
				scopes: [...principal.scopes],
				authorizationDetails: [],
				bound: { type: principal.bound.type, id: principal.bound.id },
				lastUsedAt: apiKey.lastUsedAt,
				...(apiKey.details === undefined ? {} : { details: apiKey.details }),
			};
		}
		if (principal?.via === 'apiKey') {
			const { apiKey } = principal;
			return {
				kind: 'api-key',
				id: apiKey.id,
				name: apiKey.name,
				userId: principal.user.id,
				scopes: [...(apiKey.scopes ?? resource.scopes)],
				authorizationDetails: [],
				bound:
					apiKey.bound === null
						? null
						: { type: apiKey.bound.type, id: apiKey.bound.id },
			};
		}
		if (principal !== null) return unauthenticated();
		const found = await oauth.authenticateRequest(request, {
			resource: resource.resourceUrl,
		});
		if ('refused' in found) return tokenRefusal(resource, found.refused);
		// A resource that requires DPoP takes no plain bearer token.
		if (resource.dpop?.required === true && found.ok.jkt === null) {
			return tokenRefusal(resource, { scheme: 'DPoP', error: 'invalid_token' });
		}
		return oauthCaller(found.ok);
	}

	return async (request) => {
		if (!CREDENTIALS.test(request.headers.get('authorization') ?? '')) {
			return unauthenticated();
		}
		try {
			return await resolve(request);
		} catch (error) {
			if (!(error instanceof StoreFailure)) throw error;
			return refusal(
				503,
				'unavailable',
				'The sign-in store cannot answer. Retry shortly.',
				{ 'retry-after': '5' },
			);
		}
	};
}
