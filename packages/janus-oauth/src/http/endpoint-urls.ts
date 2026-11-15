/** Where each endpoint lives, and the routes that mount them. */

import type { OAuthServer } from '../server/create';
import type {
	OAuthEndpointPaths,
	OAuthEndpointsOptions,
	OAuthRoute,
} from './endpoints';
import type { HandlerContext } from './handlers/context';
import { deviceHandler } from './handlers/device';
import { introspectHandler } from './handlers/introspect';
import { jwksHandler } from './handlers/jwks';
import { parHandler } from './handlers/par';
import { registerHandler } from './handlers/register';
import type { OAuthHandler } from './respond';
import { endpointUrl } from './urls';

export interface EndpointUrls {
	readonly authorize: URL;
	readonly token: URL;
	readonly revoke: URL;
	readonly register: URL | undefined;
	readonly jwks: URL | undefined;
	readonly introspect: URL | undefined;
	readonly deviceAuthorization: URL | undefined;
	readonly pushedAuthorizationRequest: URL | undefined;
}

/** The URL of each endpoint that is on: `register` with dynamic registration, `jwks` with JWT tokens, `introspect` with `introspection`, `deviceAuthorization` and `pushedAuthorizationRequest` with the server's options. */
export function endpointUrls(
	oauth: OAuthServer,
	options: OAuthEndpointsOptions,
	issuer: URL,
): EndpointUrls {
	const paths: OAuthEndpointPaths = options.endpoints ?? {};
	const required = (name: keyof OAuthEndpointPaths, fallback: string): URL =>
		endpointUrl(
			paths[name],
			fallback,
			issuer,
			`createOAuthEndpoints: endpoints.${name}`,
		);
	const optional = (
		name: keyof OAuthEndpointPaths,
		fallback: string,
		on: boolean,
	): URL | undefined => (on ? required(name, fallback) : undefined);
	return {
		authorize: required('authorize', '/authorize'),
		token: required('token', '/token'),
		revoke: required('revoke', '/revoke'),
		register: optional(
			'register',
			'/register',
			oauth.registration.dynamic !== 'off',
		),
		jwks: optional('jwks', '/jwks.json', oauth.jwks !== undefined),
		introspect: optional(
			'introspect',
			'/introspect',
			options.introspection !== undefined,
		),
		deviceAuthorization: optional(
			'deviceAuthorization',
			'/device_authorization',
			oauth.deviceAuthorization,
		),
		pushedAuthorizationRequest: optional(
			'pushedAuthorizationRequest',
			'/par',
			oauth.pushedAuthorizationRequests !== false,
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
	readonly deviceAuthorization: OAuthHandler | undefined;
	readonly pushedAuthorizationRequest: OAuthHandler | undefined;
}

/** The handlers that are on: those `urls` has a URL for, and the server's own `jwks`. */
export function handlersOf(
	context: HandlerContext,
	urls: EndpointUrls,
	options: OAuthEndpointsOptions,
): Pick<
	EndpointHandlers,
	| 'register'
	| 'jwks'
	| 'introspect'
	| 'deviceAuthorization'
	| 'pushedAuthorizationRequest'
> {
	const { oauth } = context;
	return {
		register:
			urls.register === undefined ? undefined : registerHandler(context),
		jwks: oauth.jwks === undefined ? undefined : jwksHandler(oauth.jwks),
		introspect:
			options.introspection === undefined
				? undefined
				: introspectHandler(context, options.introspection.authorize),
		deviceAuthorization:
			urls.deviceAuthorization === undefined
				? undefined
				: deviceHandler(context),
		pushedAuthorizationRequest:
			urls.pushedAuthorizationRequest === undefined
				? undefined
				: parHandler(context, urls.pushedAuthorizationRequest.href),
	};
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
		['POST', urls.deviceAuthorization, handlers.deviceAuthorization],
		[
			'POST',
			urls.pushedAuthorizationRequest,
			handlers.pushedAuthorizationRequest,
		],
	] as const;
	for (const [method, url, handler] of optional) {
		if (url !== undefined && handler !== undefined) {
			routes.push({ method, path: url.pathname, handler });
		}
	}
	return routes;
}
