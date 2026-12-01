import { parseDuration } from '@softistx/janus';
import {
	assertSigningKeyStore,
	type OAuthEndpoints,
	type OAuthServer,
	type SigningKeyStore,
} from '@softistx/janus-oauth';
import {
	type BackchannelContext,
	backchannelLogout,
} from './backchannel/logout';
import { scopeClaimsOf } from './claims/scopes';
import {
	discoveryHandler,
	endSessionRouteHandler,
	type HandlerContext,
	userinfoHandler,
} from './http/handlers';
import { issuersSource, type ServerSource, singleSource } from './http/source';
import {
	defaultRedirectUrl,
	discoveryPath,
	discoveryUrl,
	endSessionUrl,
	userinfoUrl,
} from './http/urls';
import { idTokenHook } from './id-token/hook';
import type {
	OidcEndpoints,
	OidcIssuers,
	OidcProvider,
	OidcProviderOptions,
} from './types';

function checkedEndSession(options: OidcProviderOptions): void {
	const end = options.endSession;
	if (end === undefined) {
		if (options.paths?.endSession !== undefined) {
			throw new TypeError(
				'createOidcProvider: paths.endSession needs the endSession option',
			);
		}
		return;
	}
	if (
		typeof end.endSession !== 'function' ||
		typeof end.confirm !== 'function'
	) {
		throw new TypeError(
			'createOidcProvider: endSession.endSession and endSession.confirm must be functions',
		);
	}
	if (typeof end.defaultRedirect !== 'string') {
		throw new TypeError(
			'createOidcProvider: endSession.defaultRedirect must be a path or an absolute URL',
		);
	}
	defaultRedirectUrl('https://issuer.invalid', end.defaultRedirect);
	endSessionUrl('https://issuer.invalid', options.paths?.endSession);
}

const MAX_RETRIES = 5;

/** The delivery settings, or `null` when `backchannelLogout` is not set; a `TypeError` for a wrong one. */
function backchannelOf(
	options: OidcProviderOptions,
): BackchannelContext | null {
	const set = options.backchannelLogout;
	if (set === undefined) return null;
	const retries = set.retries ?? 2;
	if (!Number.isInteger(retries) || retries < 0 || retries > MAX_RETRIES) {
		throw new TypeError(
			`createOidcProvider: backchannelLogout.retries must be a whole number from 0 to ${MAX_RETRIES}`,
		);
	}
	if (set.fetch !== undefined && typeof set.fetch !== 'function') {
		throw new TypeError(
			'createOidcProvider: backchannelLogout.fetch must be a function',
		);
	}
	return {
		fetch: set.fetch ?? ((input, init) => fetch(input, init)),
		timeoutMs: parseDuration(set.timeout ?? '5s', 'backchannelLogout.timeout'),
		retries,
		retryDelayMs: parseDuration(
			set.retryDelay ?? '1s',
			'backchannelLogout.retryDelay',
		),
		lifetimeMs: parseDuration(
			set.tokenLifetime ?? '2m',
			'backchannelLogout.tokenLifetime',
		),
	};
}

function checkedOptions(options: OidcProviderOptions): void {
	if (typeof options.claims !== 'function') {
		throw new TypeError('createOidcProvider: claims must be a function');
	}
	checkedEndSession(options);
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

/** Requests the routes of one issuer answer, by pathname; `null` for any other. */
function routeOf(
	request: Request,
	issuer: string,
	ctx: HandlerContext,
): 'discovery' | 'userinfo' | 'endSession' | null {
	const path = new URL(request.url).pathname;
	if (path === discoveryPath(issuer)) return 'discovery';
	if (path === userinfoUrl(issuer, ctx.userinfoPath).pathname)
		return 'userinfo';
	if (
		ctx.endSession !== null &&
		path === endSessionUrl(issuer, ctx.endSession.path).pathname
	) {
		return 'endSession';
	}
	return null;
}

function issuersOf(ctx: HandlerContext, source: ServerSource): OidcIssuers {
	const discovery = discoveryHandler(ctx, source);
	const userinfo = userinfoHandler(ctx, source);
	const endSession = endSessionRouteHandler(ctx, source);
	const handlers = { discovery, userinfo, endSession };
	return {
		async handle(request) {
			const oauth = await source.serverFor(request);
			if (oauth === null) return null;
			const route = routeOf(request, oauth.issuer, ctx);
			return route === null ? null : handlers[route](request);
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
	const base = {
		discovery,
		userinfo,
		urls: { discovery: discoveryUrl(oauth.issuer), userinfo: userinfoAt.href },
		routes: [
			{ method: 'GET', path: discoveryPath(oauth.issuer), handler: discovery },
			{ method: 'GET', path: userinfoAt.pathname, handler: userinfo },
			{ method: 'POST', path: userinfoAt.pathname, handler: userinfo },
		],
	} satisfies OidcEndpoints;
	if (ctx.endSession === null) return base;
	const endSession = endSessionRouteHandler(ctx, source);
	const endAt = endSessionUrl(oauth.issuer, ctx.endSession.path);
	return {
		...base,
		endSession,
		urls: { ...base.urls, endSession: endAt.href },
		routes: [
			...base.routes,
			{ method: 'GET', path: endAt.pathname, handler: endSession },
			{ method: 'POST', path: endAt.pathname, handler: endSession },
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
		endSession:
			options.endSession === undefined
				? null
				: { hooks: options.endSession, path: options.paths?.endSession },
		acrValuesSupported: [...new Set(options.acrValuesSupported ?? [])],
		backchannelLogout: options.backchannelLogout !== undefined,
		hooked: new Set<string>(),
	};
	const delivery = backchannelOf(options);
	const keysOf = new Map<string, SigningKeyStore>();
	if (options.paths?.userinfo !== undefined) {
		userinfoUrl('https://issuer.invalid', options.paths.userinfo);
	}
	return {
		tokenResponse({ issuer, keys }) {
			assertSigningKeyStore(keys, 'createOidcProvider: keys');
			base.hooked.add(issuer);
			keysOf.set(issuer, keys);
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
		async backchannelLogout(oauth, request) {
			if (delivery === null) {
				throw new TypeError(
					'createOidcProvider: backchannelLogout needs the backchannelLogout option',
				);
			}
			const keys = keysOf.get(oauth.issuer);
			if (keys === undefined) {
				throw new TypeError(
					`createOidcProvider: no tokenResponse hook was made for this server's issuer: pass provider.tokenResponse({ issuer, keys }) to its createOAuthServer`,
				);
			}
			return backchannelLogout(delivery, oauth, keys, request);
		},
	};
}
