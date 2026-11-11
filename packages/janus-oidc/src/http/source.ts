/** Where a request's server and its OAuth metadata come from: one server, or several issuers. */

import type {
	OAuthEndpoints,
	OAuthIssuers,
	OAuthServer,
} from '@softistx/janus-oauth';

export interface ServerSource {
	/** The request's server, or `null` for a request no issuer claims. */
	serverFor(request: Request): Promise<OAuthServer | null>;
	/** The server's RFC 8414 document. */
	metadata(
		request: Request,
		oauth: OAuthServer,
	): Promise<Record<string, unknown>>;
	/** The resource userinfo accepts tokens for. */
	resource(oauth: OAuthServer): string;
}

async function parsed(response: Response): Promise<Record<string, unknown>> {
	if (!response.ok) {
		throw new Error(
			`createOidcProvider: the OAuth metadata endpoint answered ${response.status}`,
		);
	}
	return (await response.json()) as Record<string, unknown>;
}

export function singleSource(
	oauth: OAuthServer,
	endpoints: OAuthEndpoints,
	resource: string,
): ServerSource {
	return {
		serverFor: async () => oauth,
		metadata: async () =>
			parsed(await endpoints.metadata(new Request(endpoints.urls.metadata))),
		resource: () => resource,
	};
}

export function issuersSource(
	issuers: OAuthIssuers,
	resource: string | ((issuer: string) => string),
): ServerSource {
	return {
		serverFor: (request) => issuers.serverFor(request),
		async metadata(request, oauth) {
			const issuer = new URL(oauth.issuer);
			const path = `/.well-known/oauth-authorization-server${
				issuer.pathname === '/' ? '' : issuer.pathname.replace(/\/+$/, '')
			}`;
			return parsed(
				await issuers.handle(
					new Request(new URL(path, request.url), { headers: request.headers }),
				),
			);
		},
		resource: (oauth) =>
			typeof resource === 'function' ? resource(oauth.issuer) : resource,
	};
}
