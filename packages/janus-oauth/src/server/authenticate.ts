/** Who a bearer token belongs to, for the API that accepts the tokens. */

import type { OAuthBound } from '../store/types';
import { resolveAccessToken } from './access';
import { boundOf } from './bound';
import type { ServerContext } from './options';

/** What a valid token answers. */
export interface OAuthPrincipal {
	readonly userId: string;
	readonly clientId: string;
	/** The client's name, read on each call; `null` when the client is no longer stored. */
	readonly clientName: string | null;
	readonly grantId: string;
	readonly scopes: readonly string[];
	/**
	 * The object the user bound the grant to at consent (`approve`'s `bound`),
	 * read from the grant on each call; `null` for a grant bound to none. The
	 * server never enforces it: pin the request to it.
	 */
	readonly bound: OAuthBound | null;
}

export interface OAuthAuthenticateOptions {
	/** The resource this API is: a token for another resource is refused. */
	readonly resource: string;
}

type HeadersOf = Request | Headers | { readonly headers: Headers };

function authorizationOf(request: HeadersOf): string | null {
	const headers = request instanceof Headers ? request : request.headers;
	return headers.get('authorization');
}

const BEARER = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/i;

/**
 * The principal of a request's `Authorization: Bearer` token, or `null` when
 * it carries none, or the token is unknown, lapsed, revoked, for another
 * resource, its user is gone or deactivated, or its grant is revoked or no
 * longer allows any of its scopes (the grant is looked up on each call). A
 * JWT access token must also carry a signature of a key still published; its
 * revocation is checked in the store all the same. **A store outage rejects**:
 * answer 503, never 401.
 */
export async function authenticate(
	ctx: ServerContext,
	request: HeadersOf,
	options: OAuthAuthenticateOptions,
): Promise<OAuthPrincipal | null> {
	if (!ctx.resources.has(options.resource)) {
		throw new TypeError(
			'authenticate: resource is not one of the resources given to createOAuthServer',
		);
	}
	const match = BEARER.exec(authorizationOf(request) ?? '');
	if (match?.[1] === undefined) return null;
	const found = await resolveAccessToken(ctx, match[1]);
	if (found === null || found.token.resource !== options.resource) return null;
	const client = await ctx.store.findClient(found.token.clientId);
	return {
		userId: found.token.userId,
		clientId: found.token.clientId,
		clientName: client?.name ?? null,
		grantId: found.token.grantId,
		scopes: found.scopes,
		bound: boundOf(found.grant),
	};
}
