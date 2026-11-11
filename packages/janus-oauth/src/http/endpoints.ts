/**
 * The HTTP surface of an `OAuthServer`: `(Request) => Promise<Response>`
 * handlers any framework can mount.
 */

import type { OAuthServer } from '../server/create';
import type { OAuthError } from '../server/errors';
import { authorizeHandler } from './handlers/authorize';
import type { HandlerContext } from './handlers/context';
import { introspectHandler } from './handlers/introspect';
import { jwksHandler } from './handlers/jwks';
import { metadataHandler } from './handlers/metadata';
import { registerHandler } from './handlers/register';
import { revokeHandler } from './handlers/revoke';
import { tokenHandler } from './handlers/token';
import { authorizationServerMetadata } from './metadata';
import type { OAuthHandler } from './respond';
import {
	checkedIssuer,
	endpointUrl,
	wellKnownPath,
	wellKnownUrl,
} from './urls';

export interface OAuthEndpointPaths {
	/** Default: `<issuer>/authorize`. A path from the origin (`/oauth/authorize`) or an absolute URL. */
	readonly authorize?: string;
	/** Default: `<issuer>/token`. */
	readonly token?: string;
	/** Default: `<issuer>/register`. Only served when dynamic registration is on. */
	readonly register?: string;
	/** Default: `<issuer>/revoke`. */
	readonly revoke?: string;
	/** Default: `<issuer>/jwks.json`. Only served when access tokens are JWTs. */
	readonly jwks?: string;
	/** Default: `<issuer>/introspect`. Only served when `introspection` is given. */
	readonly introspect?: string;
}

/** Turns the introspection endpoint (RFC 7662) on. Off by default: it answers who holds which token. */
export interface OAuthIntrospectionOptions {
	/**
	 * **Required.** Decides whether the caller may introspect: a confidential
	 * client or a resource server you authenticate yourself (a shared secret, mTLS,
	 * a bearer of your own). Receives a clone of the request, body unread. `false`
	 * answers 401 `invalid_client`. Until client authentication ships, there is
	 * no default: an introspection endpoint without a check is a token oracle.
	 */
	readonly authorize: (request: Request) => boolean | Promise<boolean>;
}

export interface OAuthEndpointsOptions {
	/**
	 * Your consent screen: a path (`/consent`) or an absolute URL. `authorize`
	 * redirects the user agent there with `request_id` added to its query; the
	 * screen reads it with `oauth.consent()` and decides with `oauth.approve()`
	 * or `oauth.deny()`.
	 */
	readonly consentUrl: string;
	readonly endpoints?: OAuthEndpointPaths;
	/** Serve `introspect`. Omitted: there is no such route. */
	readonly introspection?: OAuthIntrospectionOptions;
	/**
	 * What `authorize` answers when it cannot redirect the error (unknown
	 * client, unchecked redirect URI): your error page. Default: the error as
	 * a 400 JSON body.
	 */
	readonly errorPage?: (
		error: OAuthError,
		request: Request,
	) => Response | Promise<Response>;
	/** Called with every refusal, with its real description, for your logs. The caller never sees an `invalid_grant`'s cause. */
	readonly onError?: (error: OAuthError, request: Request) => void;
}

export interface OAuthRoute {
	readonly method: 'GET' | 'POST';
	/** The pathname to route, ready for a framework's router. */
	readonly path: string;
	readonly handler: OAuthHandler;
}

export interface OAuthEndpoints {
	/** `/.well-known/oauth-authorization-server`, RFC 8414: serves only at the path the issuer implies. */
	readonly metadata: OAuthHandler;
	/** GET: validates, keeps the request pending, redirects to your `consentUrl`. */
	readonly authorize: OAuthHandler;
	/** POST, form body: `authorization_code` and `refresh_token` grants. */
	readonly token: OAuthHandler;
	/** POST, JSON body: RFC 7591. Present only when dynamic registration is on. */
	readonly register: OAuthHandler | undefined;
	/** POST, form body: RFC 7009. */
	readonly revoke: OAuthHandler;
	/** GET, RFC 7517: the signing keys. Present only when access tokens are JWTs. */
	readonly jwks: OAuthHandler | undefined;
	/** POST, form body: RFC 7662. Present only when `introspection` is given. */
	readonly introspect: OAuthHandler | undefined;
	/** The absolute URL of each, as the metadata document announces it. */
	readonly urls: {
		readonly metadata: string;
		readonly authorize: string;
		readonly token: string;
		readonly register: string | undefined;
		readonly revoke: string;
		readonly jwks: string | undefined;
		readonly introspect: string | undefined;
	};
	/** Every handler with its method and pathname, to mount in a loop. */
	readonly routes: readonly OAuthRoute[];
}

/**
 * The handlers of the authorization server.
 *
 * ```ts
 * const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
 * for (const { method, path, handler } of endpoints.routes)
 *   app.on(method, path, (c) => handler(c.req.raw));
 * ```
 *
 * An `OAuthError` becomes the RFC 6749 §5.2 answer; any other exception (a
 * store failure) is rethrown for your framework's error handling.
 */
export function createOAuthEndpoints(
	oauth: OAuthServer,
	options: OAuthEndpointsOptions,
): OAuthEndpoints {
	const issuer = checkedIssuer(oauth.issuer, 'createOAuthEndpoints: issuer');
	if (options.consentUrl === '' || /^[/\\]{2}/.test(options.consentUrl)) {
		throw new TypeError(
			'createOAuthEndpoints: consentUrl must be a path or an absolute URL',
		);
	}
	const paths = options.endpoints ?? {};
	const where = (name: string) => `createOAuthEndpoints: endpoints.${name}`;
	const authorizeUrl = endpointUrl(
		paths.authorize,
		'/authorize',
		issuer,
		where('authorize'),
	);
	const tokenUrl = endpointUrl(paths.token, '/token', issuer, where('token'));
	const revokeUrl = endpointUrl(
		paths.revoke,
		'/revoke',
		issuer,
		where('revoke'),
	);
	const registerUrl =
		oauth.registration.dynamic === 'off'
			? undefined
			: endpointUrl(paths.register, '/register', issuer, where('register'));
	const jwksUrl =
		oauth.jwks === undefined
			? undefined
			: endpointUrl(paths.jwks, '/jwks.json', issuer, where('jwks'));
	const introspectUrl =
		options.introspection === undefined
			? undefined
			: endpointUrl(
					paths.introspect,
					'/introspect',
					issuer,
					where('introspect'),
				);
	const metadataPath = wellKnownPath('oauth-authorization-server', issuer);

	const urls = {
		metadata: wellKnownUrl('oauth-authorization-server', issuer),
		authorize: authorizeUrl.href,
		token: tokenUrl.href,
		register: registerUrl?.href,
		revoke: revokeUrl.href,
		jwks: jwksUrl?.href,
		introspect: introspectUrl?.href,
	};
	const document = authorizationServerMetadata(oauth, urls);

	const context: HandlerContext = {
		oauth,
		observe: (error, request) => options.onError?.(error, request),
	};
	const metadata = metadataHandler(document, metadataPath);
	const authorize = authorizeHandler(context, options);
	const token = tokenHandler(context);
	const revoke = revokeHandler(context);
	const register =
		registerUrl === undefined ? undefined : registerHandler(context);

	const jwks = oauth.jwks === undefined ? undefined : jwksHandler(oauth.jwks);
	const introspect =
		options.introspection === undefined
			? undefined
			: introspectHandler(context, options.introspection.authorize);

	const routes: OAuthRoute[] = [
		{ method: 'GET', path: metadataPath, handler: metadata },
		{ method: 'GET', path: authorizeUrl.pathname, handler: authorize },
		{ method: 'POST', path: tokenUrl.pathname, handler: token },
		{ method: 'POST', path: revokeUrl.pathname, handler: revoke },
	];
	if (register !== undefined && registerUrl !== undefined) {
		routes.push({
			method: 'POST',
			path: registerUrl.pathname,
			handler: register,
		});
	}

	if (jwks !== undefined && jwksUrl !== undefined) {
		routes.push({ method: 'GET', path: jwksUrl.pathname, handler: jwks });
	}
	if (introspect !== undefined && introspectUrl !== undefined) {
		routes.push({
			method: 'POST',
			path: introspectUrl.pathname,
			handler: introspect,
		});
	}

	return {
		metadata,
		authorize,
		token,
		register,
		revoke,
		jwks,
		introspect,
		urls,
		routes,
	};
}
