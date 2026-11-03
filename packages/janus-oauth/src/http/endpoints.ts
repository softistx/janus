/**
 * The HTTP surface of an `OAuthServer`: `(Request) => Promise<Response>`
 * handlers any framework can mount.
 */

import type { OAuthServer } from '../server/create';
import { OAuthError } from '../server/errors';
import { readForm, readJson } from './body';
import { authorizationServerMetadata } from './metadata';
import {
	empty,
	errorResponse,
	json,
	methodNotAllowed,
	notFound,
	type OAuthHandler,
	publicJson,
	redirect,
} from './respond';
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
	/** The absolute URL of each, as the metadata document announces it. */
	readonly urls: {
		readonly metadata: string;
		readonly authorize: string;
		readonly token: string;
		readonly register: string | undefined;
		readonly revoke: string;
	};
	/** Every handler with its method and pathname, to mount in a loop. */
	readonly routes: readonly OAuthRoute[];
}

function consentLocation(consentUrl: string, requestId: string): string {
	const absolute = /^[a-z][a-z0-9+.-]*:/i.test(consentUrl);
	const url = new URL(consentUrl, 'https://placeholder.invalid');
	url.searchParams.set('request_id', requestId);
	return absolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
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
	const metadataPath = wellKnownPath('oauth-authorization-server', issuer);

	const urls = {
		metadata: wellKnownUrl('oauth-authorization-server', issuer),
		authorize: authorizeUrl.href,
		token: tokenUrl.href,
		register: registerUrl?.href,
		revoke: revokeUrl.href,
	};
	const document = authorizationServerMetadata(oauth, urls);

	const observe = (error: OAuthError, request: Request) =>
		options.onError?.(error, request);

	/** Runs a handler body: an `OAuthError` is answered, anything else rethrown. */
	async function guarded(
		request: Request,
		run: () => Promise<Response>,
		clientAuthSent: boolean,
	): Promise<Response> {
		try {
			return await run();
		} catch (error) {
			if (!(error instanceof OAuthError)) throw error;
			observe(error, request);
			return errorResponse(error, { clientAuthSent });
		}
	}

	/** The clients are public: client authentication in the header is refused, not ignored. */
	function clientAuthentication(request: Request): Response | null {
		if (!request.headers.has('authorization')) return null;
		const error = new OAuthError(
			'invalid_client',
			'client authentication is not supported: clients are public (token_endpoint_auth_method "none"); send client_id in the body',
		);
		observe(error, request);
		return errorResponse(error, { clientAuthSent: true });
	}

	const metadata: OAuthHandler = async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (new URL(request.url).pathname !== metadataPath) return notFound();
		return publicJson(document);
	};

	const authorize: OAuthHandler = async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		try {
			const pending = await oauth.authorize(new URL(request.url).searchParams);
			return redirect(consentLocation(options.consentUrl, pending.requestId));
		} catch (error) {
			if (!(error instanceof OAuthError)) throw error;
			observe(error, request);
			if (error.redirectTo !== undefined) return redirect(error.redirectTo);
			if (options.errorPage !== undefined) {
				return options.errorPage(error, request);
			}
			return errorResponse(error);
		}
	};

	const token: OAuthHandler = async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const refused = clientAuthentication(request);
		if (refused !== null) return refused;
		return guarded(
			request,
			async () => json(await oauth.exchange(await readForm(request))),
			false,
		);
	};

	const revoke: OAuthHandler = async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const refused = clientAuthentication(request);
		if (refused !== null) return refused;
		return guarded(
			request,
			async () => {
				await oauth.revoke(await readForm(request));
				return empty(200);
			},
			false,
		);
	};

	const register: OAuthHandler | undefined =
		registerUrl === undefined
			? undefined
			: async (request) => {
					if (request.method !== 'POST') return methodNotAllowed('POST');
					return guarded(
						request,
						async () =>
							json(await oauth.registerClient(await readJson(request)), 201),
						false,
					);
				};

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

	return { metadata, authorize, token, register, revoke, urls, routes };
}
