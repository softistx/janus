import {
	authenticate,
	type OAuthAuthenticateOptions,
	type OAuthPrincipal,
} from './authenticate';
import { type AuthorizationView, authorize, request } from './authorize';
import {
	type Approved,
	type ApproveOptions,
	approve,
	deny,
	type OAuthApprover,
	type Redirection,
} from './decide';
import { exchangeCode, type OAuthTokenResponse } from './exchange';
import { type OAuthServerOptions, resolveOptions } from './options';
import type { OAuthParams } from './params';

/** What `consent` answers: the request, and who is signed in to decide it. */
export interface Consent {
	readonly authorization: AuthorizationView;
	/** The signed-in user, or `null` for an anonymous request: send them to sign in, then back. */
	readonly signedIn: Awaited<
		ReturnType<OAuthServerOptions['auth']['authenticate']>
	>;
}

export interface OAuthServer {
	/**
	 * Validates an `/authorize` request — PKCE `S256`, an exact `redirect_uri`,
	 * a `resource` this server serves, scopes that resource offers — and keeps
	 * it as pending. Answers what a consent screen shows. Throws `OAuthError`;
	 * its `redirectTo` is set once the redirect URI was checked.
	 */
	authorize(params: OAuthParams): Promise<AuthorizationView>;
	/** The pending request `requestId` names, or `null` when unknown, decided or lapsed. */
	request(requestId: string): Promise<AuthorizationView | null>;
	/** The pending request and who is signed in, from one request of the consent screen. */
	consent(
		httpRequest: Request | Headers,
		requestId: string,
	): Promise<Consent | null>;
	/** The user allows the request (all its scopes, or a subset): answers where to redirect, with `code`, `state` and `iss`. */
	approve(
		who: OAuthApprover,
		requestId: string,
		options?: ApproveOptions,
	): Promise<Approved>;
	/** The user refuses: answers where to redirect, with `access_denied`, `state` and `iss`. */
	deny(requestId: string): Promise<Redirection>;
	/** The token endpoint's `authorization_code` grant. Throws `OAuthError` (`toJSON()` is the body, `status` the HTTP status). */
	exchangeCode(params: OAuthParams): Promise<OAuthTokenResponse>;
	/** Who a bearer token belongs to, for the API that is `options.resource`; `null` when it is no good. */
	authenticate(
		httpRequest: Request | Headers,
		options: OAuthAuthenticateOptions,
	): Promise<OAuthPrincipal | null>;
}

/**
 * The OAuth 2.1 authorization-code flow — PKCE `S256` only, a `resource` on
 * every request (RFC 8707), opaque tokens bound to one resource and stored
 * hashed — on top of an `@nxgt/janus` instance.
 *
 * ```ts
 * const oauth = createOAuthServer({
 *   auth,
 *   store: createMemoryOAuthStore(),
 *   issuer: 'https://id.example.com',
 *   resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
 * });
 * ```
 *
 * Wrong options are a `TypeError`, at wiring time.
 */
export function createOAuthServer(options: OAuthServerOptions): OAuthServer {
	const ctx = resolveOptions(options);
	return {
		authorize: (params) => authorize(ctx, params),
		request: (id) => request(ctx, id),
		async consent(httpRequest, id) {
			const authorization = await request(ctx, id);
			if (authorization === null) return null;
			return {
				authorization,
				signedIn: await ctx.auth.authenticate(httpRequest),
			};
		},
		approve: (who, id, approveOptions = {}) =>
			approve(ctx, who, id, approveOptions),
		deny: (id) => deny(ctx, id),
		exchangeCode: (params) => exchangeCode(ctx, params),
		authenticate: (httpRequest, authOptions) =>
			authenticate(ctx, httpRequest, authOptions),
	};
}
