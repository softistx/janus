/**
 * `bearerCaller`: who an API that accepts API keys and OAuth access tokens —
 * an MCP endpoint — is called by, or the refusal to answer instead.
 */

import { StoreFailure } from '@softistx/janus';
import type { ProtectedResource } from '../../http/protected-resource';
import type {
	OAuthAuthenticateOptions,
	OAuthAuthentication,
	OAuthRefusal,
} from '../../server/authenticate';
import { type ClientCredentialsCaller, clientCaller } from './client';
import {
	type BearerServiceAccounts,
	type ServiceKeyCaller,
	serviceKeyCaller,
} from './service';
import {
	apiKeyCaller,
	type BearerAccounts,
	type BearerCaller,
	oauthCaller,
} from './user';

export type { ClientCredentialsCaller } from './client';
export type {
	BearerServiceAccounts,
	BearerServiceKey,
	ServiceKeyCaller,
} from './service';
export type { BearerAccounts, BearerApiKey, BearerCaller } from './user';

export interface BearerCallerOptions {
	/** The users and their API keys: `janus({ apiKeys })`. */
	readonly accounts: BearerAccounts;
	/** The authorization server whose access tokens are accepted. */
	readonly oauth: {
		authenticateRequest(
			request: Request,
			options: OAuthAuthenticateOptions,
		): Promise<OAuthAuthentication>;
	};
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

/** The options of a caller that also takes service keys. */
export interface BearerServiceCallerOptions
	extends Omit<BearerCallerOptions, 'accounts'> {
	/** The users and their keys, service keys included: `janus({ apiKeys: { service } })`. */
	readonly accounts: BearerServiceAccounts;
	/** Opts in: a service key is accepted and answers as a {@link ServiceKeyCaller}. */
	readonly serviceKeys: true;
}

/** The options of a caller that also takes client-only tokens (`client_credentials`). */
export interface BearerClientCallerOptions extends BearerCallerOptions {
	/** Opts in: a client-only token is accepted and answers as a {@link ClientCredentialsCaller}. The resource must also opt in at the server (`resources[url].clientCredentials`). */
	readonly clientCredentials: true;
}

/** The options of a caller that takes service keys and client-only tokens. */
export interface BearerServiceClientCallerOptions
	extends BearerServiceCallerOptions {
	readonly clientCredentials: true;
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
 * - **401 `invalid_token`** for a client-only token (`client_credentials`)
 *   unless `clientCredentials: true` is passed, as for a service key without
 *   `serviceKeys: true`; with it the caller is a {@link ClientCredentialsCaller}
 *   (`kind: 'client'`, `userId: null`, `clientId`);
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
	options: BearerClientCallerOptions,
): BearerCallerOf<BearerCaller | ClientCredentialsCaller>;
export function bearerCaller(
	options: BearerServiceClientCallerOptions,
): BearerCallerOf<BearerCaller | ServiceKeyCaller | ClientCredentialsCaller>;
export function bearerCaller(
	options:
		| BearerCallerOptions
		| BearerServiceCallerOptions
		| BearerClientCallerOptions
		| BearerServiceClientCallerOptions,
): BearerCallerOf<BearerCaller | ServiceKeyCaller | ClientCredentialsCaller> {
	const { oauth, resource } = options;
	const accounts: BearerServiceAccounts | BearerAccounts = options.accounts;
	const service = 'serviceKeys' in options && options.serviceKeys === true;
	const clients =
		'clientCredentials' in options && options.clientCredentials === true;
	const unauthenticated = () =>
		refusal(
			401,
			'unauthenticated',
			'Send an API key or an OAuth access token as `Authorization: Bearer <token>`. Sessions are not accepted here.',
			{ 'www-authenticate': resource.challengeHeader() },
		);

	async function resolve(
		request: Request,
	): Promise<
		BearerCaller | ServiceKeyCaller | ClientCredentialsCaller | Response
	> {
		const principal = service
			? await (accounts as BearerServiceAccounts).authenticate(request, {
					apiKey: true,
					service: true,
				})
			: await (accounts as BearerAccounts).authenticate(request, {
					apiKey: true,
				});
		if (principal?.via === 'serviceKey') return serviceKeyCaller(principal);
		if (principal?.via === 'apiKey') {
			return apiKeyCaller(principal, resource.scopes);
		}
		if (principal !== null) return unauthenticated();
		const found = await oauth.authenticateRequest(request, {
			resource: resource.resourceUrl,
			...(clients ? { clientCredentials: true } : {}),
		});
		if ('refused' in found) return tokenRefusal(resource, found.refused);
		// A resource that requires DPoP takes no plain bearer token.
		if (resource.dpop?.required === true && found.ok.jkt === null) {
			return tokenRefusal(resource, { scheme: 'DPoP', error: 'invalid_token' });
		}
		if (found.ok.subjectType === 'client') {
			// Never without the opt-in, whatever `oauth` answered: a machine's token is no user's.
			return clients
				? clientCaller(found.ok)
				: tokenRefusal(resource, {
						scheme: found.ok.jkt === null ? 'Bearer' : 'DPoP',
						error: 'invalid_token',
					});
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
