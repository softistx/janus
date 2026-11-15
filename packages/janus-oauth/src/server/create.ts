import { publicJwks } from '../keys/jwks';
import { createClient } from '../registration/create-client';
import { registerClient } from '../registration/dynamic';
import { authenticate, authenticateRequest } from './authenticate';
import { authorize, request } from './authorize';
import { authenticateClient, clientInfo } from './client-auth';
import { approve, deny } from './decide';
import { authorizeDevice } from './device/authorize';
import { approveDevice, denyDevice, deviceRequest } from './device/decide';
import { exchangeDeviceCode } from './device/exchange';
import { exchange, exchangeCode } from './exchange';
import { createGrants } from './grants';
import { introspect } from './introspect';
import { type OAuthServerOptions, resolveOptions } from './options';
import { pushAuthorizationRequest } from './par/push';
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
		exchangeCode: (params, credentials, dpop) =>
			exchangeCode(ctx, params, credentials, dpop),
		exchangeRefreshToken: (params, credentials, dpop) =>
			exchangeRefreshToken(ctx, params, credentials, dpop),
		authorizeDevice: (params, credentials) =>
			authorizeDevice(ctx, params, credentials),
		pushAuthorizationRequest: (params, credentials, dpop) =>
			pushAuthorizationRequest(ctx, params, credentials ?? null, dpop),
		deviceRequest: (userCode) => deviceRequest(ctx, userCode),
		approveDevice: (who, userCode, approveOptions = {}) =>
			approveDevice(ctx, who, userCode, approveOptions),
		denyDevice: (userCode) => denyDevice(ctx, userCode),
		exchangeDeviceCode: (params, credentials, dpop) =>
			exchangeDeviceCode(ctx, params, credentials, dpop),
		exchange: (params, credentials, dpop) =>
			exchange(ctx, params, credentials, dpop),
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
			createClient(
				{ store: ctx.store, now: ctx.clock.now(), dpop: ctx.dpop !== null },
				client,
			),
		deviceAuthorization: ctx.device !== null,
		pushedAuthorizationRequests:
			ctx.par === null ? false : { required: ctx.par.required },
		dpop:
			ctx.dpop === null
				? false
				: { required: ctx.dpop.required, algorithms: ctx.dpop.algorithms },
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
					deviceGrant: ctx.device?.dynamicClients === true,
					dpop: ctx.dpop !== null,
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
		authenticateRequest: (httpRequest, authOptions) =>
			authenticateRequest(ctx, httpRequest, authOptions),
	};
}

export type { Consent, OAuthServer } from './server-type';
