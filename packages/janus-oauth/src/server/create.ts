import { publicJwks } from '../keys/jwks';
import type { Jwks } from '../keys/types';
import {
	type OAuthRegisteredClient,
	registerClient,
} from '../registration/dynamic';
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
import { OAuthError } from './errors';
import { exchangeCode, type OAuthTokenResponse } from './exchange';
import { createGrants, type OAuthGrants } from './grants';
import {
	introspect,
	type OAuthIntrospection,
	type OAuthIntrospectOptions,
} from './introspect';
import { type OAuthServerOptions, resolveOptions } from './options';
import { type OAuthParams, param } from './params';
import { exchangeRefreshToken } from './refresh';
import { revoke } from './revoke';

/** What `consent` answers: the request, and who is signed in to decide it. */
export interface Consent {
	readonly authorization: AuthorizationView;
	/** The signed-in user, or `null` for an anonymous request: send them to sign in, then back. */
	readonly signedIn: Awaited<
		ReturnType<OAuthServerOptions['auth']['authenticate']>
	>;
}

export interface OAuthServer {
	/** The issuer identifier, as given to `createOAuthServer` (RFC 8414 `issuer`). */
	readonly issuer: string;
	/** Every scope any resource offers, sorted: the metadata's `scopes_supported`. */
	readonly scopes: readonly string[];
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
	/** The token endpoint's `refresh_token` grant: rotates the token (a reuse revokes the grant) and answers a new pair. Throws `OAuthError`. */
	exchangeRefreshToken(params: OAuthParams): Promise<OAuthTokenResponse>;
	/** The token endpoint: `exchangeCode` or `exchangeRefreshToken` by `grant_type`; any other is `unsupported_grant_type`. */
	exchange(params: OAuthParams): Promise<OAuthTokenResponse>;
	/** RFC 7009 revocation of an access or refresh token; `client_id` is required (`invalid_request` without it) and must be the token's client. Idempotent: an unknown token succeeds. A refresh token revokes its grant and every token of it. */
	revoke(params: OAuthParams): Promise<void>;
	/**
	 * Which registration paths are on, for the metadata document
	 * (`registration_endpoint`, `client_id_metadata_document_supported`).
	 */
	readonly registration: {
		readonly dynamic: 'off' | 'open' | 'restricted';
		readonly metadataDocuments: boolean;
	};
	/**
	 * RFC 7591 registration of a client from the request's parsed JSON body.
	 * Throws `OAuthError` (`invalid_redirect_uri`, `invalid_client_metadata`;
	 * `invalid_request` when registration is `'off'`). Public clients only. The
	 * answer is the RFC 7591 §3.2.1 body, to send with status 201.
	 */
	registerClient(body: unknown): Promise<OAuthRegisteredClient>;
	/**
	 * RFC 7662 introspection of an access token (opaque or JWT): its claims, or
	 * `{ active: false }` for one that is unknown, lapsed or revoked. **It
	 * authenticates nobody**: the caller must be checked first (the endpoint's
	 * `introspection.authorize`). `options.resources` limits the answer to
	 * tokens of those resources. Throws `OAuthError` without a `token`.
	 */
	introspect(
		params: OAuthParams,
		options?: OAuthIntrospectOptions,
	): Promise<OAuthIntrospection>;
	/**
	 * The JWKS of the signing keys (current, next and not-yet-expired retired,
	 * public members only); present only when access tokens are JWTs.
	 */
	readonly jwks: (() => Promise<Jwks>) | undefined;
	/** What users allowed: list it, revoke one, revoke all. */
	readonly grants: OAuthGrants;
	/** Who a bearer token belongs to, for the API that is `options.resource`; `null` when it is no good. */
	authenticate(
		httpRequest: Request | Headers,
		options: OAuthAuthenticateOptions,
	): Promise<OAuthPrincipal | null>;
}

/**
 * The OAuth 2.1 authorization-code flow — PKCE `S256` only, a `resource` on
 * every request (RFC 8707), opaque tokens bound to one resource and stored
 * hashed — on top of an `@softistx/janus` instance.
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
	const signingKeys = ctx.signingKeys;
	return {
		issuer: ctx.issuer,
		scopes: [
			...new Set([...ctx.resources.values()].flatMap((r) => r.scopes)),
		].sort(),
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
		exchangeRefreshToken: (params) => exchangeRefreshToken(ctx, params),
		async exchange(params) {
			const type = param(
				params,
				'grant_type',
				(d) => new OAuthError('invalid_request', d),
			);
			if (type === 'authorization_code') return exchangeCode(ctx, params);
			if (type === 'refresh_token') return exchangeRefreshToken(ctx, params);
			throw type === undefined
				? new OAuthError('invalid_request', 'grant_type is required')
				: new OAuthError(
						'unsupported_grant_type',
						'grant_type must be authorization_code or refresh_token',
					);
		},
		revoke: (params) => revoke(ctx, params),
		registration: {
			dynamic:
				ctx.dynamicRegistration === 'off' || ctx.dynamicRegistration === 'open'
					? ctx.dynamicRegistration
					: 'restricted',
			metadataDocuments: ctx.fetchMetadata !== null,
		},
		registerClient: (body) =>
			registerClient(
				{
					policy: ctx.dynamicRegistration,
					store: ctx.store,
					now: ctx.clock.now(),
				},
				body,
			),
		introspect: (params, introspectOptions) =>
			introspect(ctx, params, introspectOptions),
		jwks:
			signingKeys === null
				? undefined
				: () => publicJwks(signingKeys, ctx.clock.now()),
		grants: createGrants(ctx),
		authenticate: (httpRequest, authOptions) =>
			authenticate(ctx, httpRequest, authOptions),
	};
}
