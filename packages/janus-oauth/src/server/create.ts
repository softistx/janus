import { publicJwks } from '../keys/jwks';
import {
	authenticate,
	authenticateRequest,
	type OAuthAuthenticateInput,
	type OAuthAuthenticateOptions,
} from './authenticate';
import { supportedDetailTypes } from './authorization-details/options';
import { authorize, request } from './authorize';
import { approve, deny } from './decide';
import { createGrants } from './grants';
import { introspect } from './introspect';
import { endpointMembers, registrationMembers } from './members';
import { type OAuthServerOptions, resolveOptions } from './options';
import { revokeSession } from './revoke-session';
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
		authorizationDetailsTypes: supportedDetailTypes(ctx.resources.values()),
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
		deny: (id, options) => deny(ctx, id, options),
		deviceAuthorization: ctx.device !== null,
		tokenExchange: ctx.tokenExchange !== false,
		clientCredentials: ctx.clientCredentials,
		pushedAuthorizationRequests:
			ctx.par === null ? false : { required: ctx.par.required === true },
		dpop:
			ctx.dpop === null
				? false
				: {
						required: ctx.dpop.required === true,
						algorithms: ctx.dpop.algorithms,
					},
		...endpointMembers(ctx),
		...registrationMembers(ctx),
		introspect: (params, introspectOptions) =>
			introspect(ctx, params, introspectOptions),
		jwks:
			signingKeys === null
				? undefined
				: () => publicJwks(signingKeys, ctx.clock.now()),
		grants: createGrants(ctx),
		revokeSession: (sid) => revokeSession(ctx, sid),
		authenticate: ((
			httpRequest: OAuthAuthenticateInput,
			authOptions: OAuthAuthenticateOptions,
		) =>
			authenticate(
				ctx,
				httpRequest,
				authOptions,
			)) as OAuthServer['authenticate'],
		authenticateRequest: ((
			httpRequest: OAuthAuthenticateInput,
			authOptions: OAuthAuthenticateOptions,
		) =>
			authenticateRequest(
				ctx,
				httpRequest,
				authOptions,
			)) as OAuthServer['authenticateRequest'],
	};
}

export type { Consent, OAuthServer } from './server-type';
