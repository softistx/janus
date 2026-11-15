/**
 * The HTTP surface of an `OAuthServer`: `(Request) => Promise<Response>`
 * handlers any framework can mount.
 */

import type { OAuthClientInfo } from '../server/client-auth';
import type { OAuthServer } from '../server/create';
import type { OAuthError } from '../server/errors';
import { endpointUrls, routesOf } from './endpoint-urls';
import { authorizeHandler } from './handlers/authorize';
import type { HandlerContext } from './handlers/context';
import { deviceHandler } from './handlers/device';
import { introspectHandler } from './handlers/introspect';
import { jwksHandler } from './handlers/jwks';
import { metadataHandler } from './handlers/metadata';
import { parHandler } from './handlers/par';
import { registerHandler } from './handlers/register';
import { revokeHandler } from './handlers/revoke';
import { tokenHandler } from './handlers/token';
import { authorizationServerMetadata } from './metadata';
import type { OAuthHandler } from './respond';
import { checkedIssuer, wellKnownPath, wellKnownUrl } from './urls';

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
	/** Default: `<issuer>/device_authorization`. Only served when `deviceAuthorization` is set on the server. */
	readonly deviceAuthorization?: string;
	/** Default: `<issuer>/par`. Only served when `pushedAuthorizationRequests` is set on the server. */
	readonly pushedAuthorizationRequest?: string;
}

/** An authenticated resource server: it may introspect the tokens of these resources only. */
export interface OAuthIntrospectionCaller {
	readonly resources: readonly string[];
}

/** Turns the introspection endpoint (RFC 7662) on. Off by default: it answers who holds which token. */
export interface OAuthIntrospectionOptions {
	/**
	 * **Required.** Decides what the caller may introspect, **after** the
	 * endpoint authenticated it as a confidential client (`client_secret_basic`,
	 * in the Authorization header: no Basic header, a public client or a wrong
	 * secret is a 401 `invalid_client` and `authorize` is not called). Receives
	 * a clone of the request, body unread, and the authenticated client, so
	 * you can map it to the resources it serves. `false` answers 401
	 * `invalid_client`. `{ resources }` admits the caller for tokens of those
	 * resources only (RFC 7662 §4: any other token is `active: false`); `true`
	 * admits all of them, for a trusted gateway. There is no default: an
	 * introspection endpoint that admits every client is a token oracle.
	 */
	readonly authorize: (
		request: Request,
		client: OAuthClientInfo,
	) =>
		| boolean
		| OAuthIntrospectionCaller
		| Promise<boolean | OAuthIntrospectionCaller>;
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
	/** POST, form body: `authorization_code`, `refresh_token` and device (RFC 8628 §3.4) grants. */
	readonly token: OAuthHandler;
	/** POST, JSON body: RFC 7591. Present only when dynamic registration is on. */
	readonly register: OAuthHandler | undefined;
	/** POST, form body: RFC 7009. */
	readonly revoke: OAuthHandler;
	/** GET, RFC 7517: the signing keys. Present only when access tokens are JWTs. */
	readonly jwks: OAuthHandler | undefined;
	/** POST, form body: RFC 7662. Present only when `introspection` is given. */
	readonly introspect: OAuthHandler | undefined;
	/** POST, form body: RFC 8628 §3.1. Present only when the server's `deviceAuthorization` is set. */
	readonly deviceAuthorization: OAuthHandler | undefined;
	/** POST, form body: RFC 9126 §2.1. Present only when the server's `pushedAuthorizationRequests` is set. */
	readonly pushedAuthorizationRequest: OAuthHandler | undefined;
	/** The absolute URL of each, as the metadata document announces it. */
	readonly urls: {
		readonly metadata: string;
		readonly authorize: string;
		readonly token: string;
		readonly register: string | undefined;
		readonly revoke: string;
		readonly jwks: string | undefined;
		readonly introspect: string | undefined;
		readonly deviceAuthorization: string | undefined;
		readonly pushedAuthorizationRequest: string | undefined;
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
	if (
		options.introspection !== undefined &&
		typeof options.introspection.authorize !== 'function'
	) {
		throw new TypeError(
			'createOAuthEndpoints: introspection.authorize must be a function',
		);
	}
	const found = endpointUrls(oauth, options, issuer);
	const metadataPath = wellKnownPath('oauth-authorization-server', issuer);
	const urls = {
		metadata: wellKnownUrl('oauth-authorization-server', issuer),
		authorize: found.authorize.href,
		token: found.token.href,
		register: found.register?.href,
		revoke: found.revoke.href,
		jwks: found.jwks?.href,
		introspect: found.introspect?.href,
		deviceAuthorization: found.deviceAuthorization?.href,
		pushedAuthorizationRequest: found.pushedAuthorizationRequest?.href,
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
		found.register === undefined ? undefined : registerHandler(context);

	const jwks = oauth.jwks === undefined ? undefined : jwksHandler(oauth.jwks);
	const introspect =
		options.introspection === undefined
			? undefined
			: introspectHandler(context, options.introspection.authorize);

	const deviceAuthorization =
		found.deviceAuthorization === undefined
			? undefined
			: deviceHandler(context);

	const pushedAuthorizationRequest =
		found.pushedAuthorizationRequest === undefined
			? undefined
			: parHandler(context);

	const handlers = {
		metadata,
		authorize,
		token,
		register,
		revoke,
		jwks,
		introspect,
		deviceAuthorization,
		pushedAuthorizationRequest,
	};
	const routes = routesOf(handlers, found, metadataPath);

	return {
		metadata,
		authorize,
		token,
		register,
		revoke,
		jwks,
		introspect,
		deviceAuthorization,
		pushedAuthorizationRequest,
		urls,
		routes,
	};
}
