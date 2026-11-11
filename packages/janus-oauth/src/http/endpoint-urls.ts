/** Where each endpoint lives, and the routes that mount them. */

import type { OAuthServer } from '../server/create';
import type {
	OAuthEndpointPaths,
	OAuthEndpointsOptions,
	OAuthRoute,
} from './endpoints';
import type { OAuthHandler } from './respond';
import { endpointUrl } from './urls';

export interface EndpointUrls {
	readonly authorize: URL;
	readonly token: URL;
	readonly revoke: URL;
	readonly register: URL | undefined;
	readonly jwks: URL | undefined;
	readonly introspect: URL | undefined;
}

/** The URL of each endpoint that is on: `register` with dynamic registration, `jwks` with JWT tokens, `introspect` with `introspection`. */
export function endpointUrls(
	oauth: OAuthServer,
	options: OAuthEndpointsOptions,
	issuer: URL,
): EndpointUrls {
	const paths: OAuthEndpointPaths = options.endpoints ?? {};
	const at = (
		name: keyof OAuthEndpointPaths,
		fallback: string,
		on = true,
	): URL | undefined =>
		on
			? endpointUrl(
					paths[name],
					fallback,
					issuer,
					`createOAuthEndpoints: endpoints.${name}`,
				)
			: undefined;
	return {
		authorize: at('authorize', '/authorize') as URL,
		token: at('token', '/token') as URL,
		revoke: at('revoke', '/revoke') as URL,
		register: at('register', '/register', oauth.registration.dynamic !== 'off'),
		jwks: at('jwks', '/jwks.json', oauth.jwks !== undefined),
		introspect: at(
			'introspect',
			'/introspect',
			options.introspection !== undefined,
		),
	};
}

export interface EndpointHandlers {
	readonly metadata: OAuthHandler;
	readonly authorize: OAuthHandler;
	readonly token: OAuthHandler;
	readonly revoke: OAuthHandler;
	readonly register: OAuthHandler | undefined;
	readonly jwks: OAuthHandler | undefined;
	readonly introspect: OAuthHandler | undefined;
}

/** Every handler that is on with its method and pathname. */
export function routesOf(
	handlers: EndpointHandlers,
	urls: EndpointUrls,
	metadataPath: string,
): OAuthRoute[] {
	const routes: OAuthRoute[] = [
		{ method: 'GET', path: metadataPath, handler: handlers.metadata },
		{
			method: 'GET',
			path: urls.authorize.pathname,
			handler: handlers.authorize,
		},
		{ method: 'POST', path: urls.token.pathname, handler: handlers.token },
		{ method: 'POST', path: urls.revoke.pathname, handler: handlers.revoke },
	];
	const optional = [
		['POST', urls.register, handlers.register],
		['GET', urls.jwks, handlers.jwks],
		['POST', urls.introspect, handlers.introspect],
	] as const;
	for (const [method, url, handler] of optional) {
		if (url !== undefined && handler !== undefined) {
			routes.push({ method, path: url.pathname, handler });
		}
	}
	return routes;
}
