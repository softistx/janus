/**
 * `bearerCaller`: who an API that accepts API keys and OAuth access tokens —
 * an MCP endpoint — is called by, or the refusal to answer instead.
 */

import { StoreFailure } from '@softistx/janus';
import type { ProtectedResource } from '../http/protected-resource';
import type { OAuthPrincipal } from '../server/authenticate';
import type { OAuthServer } from '../server/create';
import type { OAuthBound } from '../store/types';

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

export interface BearerCallerOptions {
	/** The users and their API keys: `janus({ apiKeys })`. */
	readonly accounts: BearerAccounts;
	/** The authorization server whose access tokens are accepted. */
	readonly oauth: Pick<OAuthServer, 'authenticate'>;
	/**
	 * This API, as `protectedResource()` describes it: a token for another
	 * resource is refused, the 401's challenge points at its metadata, and an
	 * unscoped key holds its `scopes`.
	 */
	readonly resource: Pick<
		ProtectedResource,
		'resourceUrl' | 'scopes' | 'challengeHeader'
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
	/** The one object the key or grant acts in; `null` for none. Pin the request to it. */
	readonly bound: OAuthBound | null;
}

/** Resolves a request to its caller, or to the `Response` to answer instead. */
export type BearerCallerOf = (
	request: Request,
) => Promise<BearerCaller | Response>;

const BEARER = /^Bearer\s/i;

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
	bound: principal.bound,
});

/**
 * Who a request's `Authorization: Bearer` credential is: an API key of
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
 * - **503 `unavailable`**, with `Retry-After: 5`, when a store throws
 *   `StoreFailure`: an outage is never a 401.
 *
 * Any other error rejects.
 */
export function bearerCaller(options: BearerCallerOptions): BearerCallerOf {
	const { accounts, oauth, resource } = options;
	const unauthenticated = () =>
		refusal(
			401,
			'unauthenticated',
			'Send an API key or an OAuth access token as `Authorization: Bearer <token>`. Sessions are not accepted here.',
			{ 'www-authenticate': resource.challengeHeader() },
		);

	async function resolve(request: Request): Promise<BearerCaller | Response> {
		const principal = await accounts.authenticate(request, { apiKey: true });
		if (principal?.via === 'apiKey') {
			const { apiKey } = principal;
			return {
				kind: 'api-key',
				id: apiKey.id,
				name: apiKey.name,
				userId: principal.user.id,
				scopes: [...(apiKey.scopes ?? resource.scopes)],
				bound:
					apiKey.bound === null
						? null
						: { type: apiKey.bound.type, id: apiKey.bound.id },
			};
		}
		if (principal !== null) return unauthenticated();
		const found = await oauth.authenticate(request, {
			resource: resource.resourceUrl,
		});
		if (found !== null) return oauthCaller(found);
		return refusal(
			401,
			'invalid_token',
			'The token is unknown, expired, revoked or for another resource.',
			{
				'www-authenticate': resource.challengeHeader({
					error: 'invalid_token',
				}),
			},
		);
	}

	return async (request) => {
		if (!BEARER.test(request.headers.get('authorization') ?? '')) {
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
