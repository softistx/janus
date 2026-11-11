import { publicJwks } from '../keys/jwks';
import { createClient } from '../registration/create-client';
import { registerClient } from '../registration/dynamic';
import { authenticate } from './authenticate';
import { authorize, request } from './authorize';
import { authenticateClient, clientInfo } from './client-auth';
import { approve, deny } from './decide';
import { OAuthError } from './errors';
import { exchangeCode } from './exchange';
import { createGrants } from './grants';
import { introspect } from './introspect';
import { type OAuthServerOptions, resolveOptions } from './options';
import { param } from './params';
import { exchangeRefreshToken } from './refresh';
import { revoke } from './revoke';
import type { OAuthServer } from './server-type';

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
		exchangeCode: (params, credentials) =>
			exchangeCode(ctx, params, credentials),
		exchangeRefreshToken: (params, credentials) =>
			exchangeRefreshToken(ctx, params, credentials),
		async exchange(params, credentials) {
			const type = param(
				params,
				'grant_type',
				(d) => new OAuthError('invalid_request', d),
			);
			if (type === 'authorization_code') {
				return exchangeCode(ctx, params, credentials);
			}
			if (type === 'refresh_token') {
				return exchangeRefreshToken(ctx, params, credentials);
			}
			throw type === undefined
				? new OAuthError('invalid_request', 'grant_type is required')
				: new OAuthError(
						'unsupported_grant_type',
						'grant_type must be authorization_code or refresh_token',
					);
		},
		revoke: (params, credentials) => revoke(ctx, params, credentials),
		async authenticateClient(params, credentials, authOptions) {
			const client = await authenticateClient(
				ctx,
				params,
				credentials,
				authOptions,
			);
			return client === null ? null : clientInfo(client);
		},
		createClient: (client) =>
			createClient({ store: ctx.store, now: ctx.clock.now() }, client),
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

export type { Consent, OAuthServer } from './server-type';
