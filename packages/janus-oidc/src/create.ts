import { parseDuration } from '@softistx/janus';
import {
	assertSigningKeyStore,
	type OAuthEndpoints,
	type OAuthServer,
} from '@softistx/janus-oauth';
import { scopeClaimsOf } from './claims/scopes';
import {
	discoveryHandler,
	type HandlerContext,
	userinfoHandler,
} from './http/handlers';
import { issuersSource, type ServerSource, singleSource } from './http/source';
import { discoveryPath, discoveryUrl, userinfoUrl } from './http/urls';
import { idTokenHook } from './id-token/hook';
import type {
	OidcEndpoints,
	OidcIssuers,
	OidcProvider,
	OidcProviderOptions,
} from './types';

function checkedOptions(options: OidcProviderOptions): void {
	if (typeof options.claims !== 'function') {
		throw new TypeError('createOidcProvider: claims must be a function');
	}
	const acr = options.acrValuesSupported;
	if (
		acr !== undefined &&
		(!Array.isArray(acr) ||
			acr.some(
				(one) => typeof one !== 'string' || one === '' || /\s/.test(one),
			))
	) {
		throw new TypeError(
			'createOidcProvider: acrValuesSupported must be a list of non-empty values without spaces',
		);
	}
}

/** Requests the two routes of one issuer answer, by pathname; `null` for any other. */
function routeOf(
	request: Request,
	issuer: string,
	userinfoPath: string | undefined,
): 'discovery' | 'userinfo' | null {
	const path = new URL(request.url).pathname;
	if (path === discoveryPath(issuer)) return 'discovery';
	if (path === userinfoUrl(issuer, userinfoPath).pathname) return 'userinfo';
	return null;
}

function issuersOf(ctx: HandlerContext, source: ServerSource): OidcIssuers {
	const discovery = discoveryHandler(ctx, source);
	const userinfo = userinfoHandler(ctx, source);
	return {
		async handle(request) {
			const oauth = await source.serverFor(request);
			if (oauth === null) return null;
			const route = routeOf(request, oauth.issuer, ctx.userinfoPath);
			if (route === null) return null;
			return route === 'discovery' ? discovery(request) : userinfo(request);
		},
	};
}

function endpointsOf(
	ctx: HandlerContext,
	oauth: OAuthServer,
	oauthEndpoints: OAuthEndpoints,
	resource: string,
): OidcEndpoints {
	if (oauth.jwks === undefined) {
		throw new TypeError(
			"createOidcProvider: the server has no JWKS: give createOAuthServer accessTokens: { format: 'jwt', keys }",
		);
	}
	if (!ctx.hooked.has(oauth.issuer)) {
		throw new TypeError(
			`createOidcProvider: no tokenResponse hook was made for this server's issuer: pass provider.tokenResponse({ issuer, keys }) to its createOAuthServer`,
		);
	}
	const source = singleSource(oauth, oauthEndpoints, resource);
	const discovery = discoveryHandler(ctx, source);
	const userinfo = userinfoHandler(ctx, source);
	const userinfoAt = userinfoUrl(oauth.issuer, ctx.userinfoPath);
	return {
		discovery,
		userinfo,
		urls: { discovery: discoveryUrl(oauth.issuer), userinfo: userinfoAt.href },
		routes: [
			{ method: 'GET', path: discoveryPath(oauth.issuer), handler: discovery },
			{ method: 'GET', path: userinfoAt.pathname, handler: userinfo },
			{ method: 'POST', path: userinfoAt.pathname, handler: userinfo },
		],
	};
}

/**
 * An OpenID Connect provider on top of `@softistx/janus-oauth`: the
 * `tokenResponse` hook that adds `id_token`, and the userinfo and discovery
 * handlers. It holds no state of its own beyond the issuers it made a hook
 * for. Wrong options are a `TypeError`, at wiring time.
 *
 * ```ts
 * const oidc = createOidcProvider({ claims: async ({ id }) => profileOf(id) });
 * const oauth = createOAuthServer({
 *   …,
 *   accessTokens: { format: 'jwt', keys },
 *   tokenResponse: oidc.tokenResponse({ issuer, keys }),
 * });
 * const { routes } = oidc.endpoints(oauth, endpoints, { resource });
 * ```
 */
export function createOidcProvider(options: OidcProviderOptions): OidcProvider {
	checkedOptions(options);
	const lifetime = options.idToken?.lifetime;
	const lifetimeMs =
		lifetime === undefined ? null : parseDuration(lifetime, 'idToken.lifetime');
	const base = {
		claims: options.claims,
		scopeClaims: scopeClaimsOf(options.scopeClaims),
		userinfoPath: options.paths?.userinfo,
		acrValuesSupported: [...new Set(options.acrValuesSupported ?? [])],
		hooked: new Set<string>(),
	};
	if (options.paths?.userinfo !== undefined) {
		userinfoUrl('https://issuer.invalid', options.paths.userinfo);
	}
	return {
		tokenResponse({ issuer, keys }) {
			assertSigningKeyStore(keys, 'createOidcProvider: keys');
			base.hooked.add(issuer);
			return idTokenHook({
				issuer,
				keys,
				lifetimeMs,
				includeClaims: options.idToken?.includeClaims ?? false,
				scopeClaims: base.scopeClaims,
				claims: base.claims,
			});
		},
		endpoints: (oauth, oauthEndpoints, { resource }) =>
			endpointsOf(base, oauth, oauthEndpoints, resource),
		issuers: (issuers, { resource }) =>
			issuersOf(base, issuersSource(issuers, resource)),
	};
}
