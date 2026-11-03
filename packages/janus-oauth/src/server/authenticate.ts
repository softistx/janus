/** Who a bearer token belongs to, for the API that accepts the tokens. */

import { hashOAuthSecret } from '../secrets';
import type { ServerContext } from './options';

/** What a valid token answers. */
export interface OAuthPrincipal {
	readonly userId: string;
	readonly clientId: string;
	readonly grantId: string;
	readonly scopes: readonly string[];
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
 * longer allows any of its scopes (the grant is looked up on each call). **A store outage rejects**: answer
 * 503, never 401.
 */
export async function authenticate(
	ctx: ServerContext,
	request: HeadersOf,
	options: OAuthAuthenticateOptions,
): Promise<OAuthPrincipal | null> {
	if (!ctx.resources.has(options.resource)) {
		throw new TypeError(
			`authenticate: "${options.resource}" is not one of the resources given to createOAuthServer`,
		);
	}
	const match = BEARER.exec(authorizationOf(request) ?? '');
	if (match?.[1] === undefined) return null;
	const token = await ctx.store.findAccessToken(hashOAuthSecret(match[1]));
	if (
		token === null ||
		token.revokedAt !== null ||
		token.expiresAt <= ctx.clock.now() ||
		token.resource !== options.resource
	) {
		return null;
	}
	const user = await ctx.auth.findUser(token.userId);
	if (user === null || !user.active) return null;
	// A later, narrower consent shrinks the grant: a token never carries more than it allows.
	const grant = await ctx.store.findGrant(token.grantId);
	if (grant === null || grant.revokedAt !== null) return null;
	const scopes = token.scopes.filter((s) => grant.scopes.includes(s));
	if (scopes.length === 0) return null;
	return {
		userId: token.userId,
		clientId: token.clientId,
		grantId: token.grantId,
		scopes,
	};
}
