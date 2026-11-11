import { createOAuthEndpoints, type OAuthEndpoints } from '../http/endpoints';
import { createOAuthServer, type OAuthServer } from '../server/create';
import type { OAuthServerOptions } from '../server/options';
import type { OAuthIssuerKey, OAuthIssuersOptions } from './types';

/** One issuer's built server, and its endpoints once `handle` first needs them. */
export interface BuiltIssuer {
	readonly server: OAuthServer;
	endpoints(): OAuthEndpoints;
}

/** The shape `resolve` must answer: a bug of the application's, so a `TypeError`. */
export function checkedKey<T extends OAuthIssuerKey>(resolved: T): T {
	if (
		typeof resolved !== 'object' ||
		typeof resolved.issuer !== 'string' ||
		resolved.issuer === '' ||
		typeof resolved.version !== 'string'
	) {
		throw new TypeError(
			'createOAuthIssuers: resolve must answer null or { issuer, version } with two strings',
		);
	}
	return resolved;
}

/** Builds the server of one resolved issuer, refusing options that name another issuer. */
export async function buildIssuer<T extends OAuthIssuerKey>(
	options: OAuthIssuersOptions<T>,
	withSharedFetcher: (options: OAuthServerOptions) => OAuthServerOptions,
	resolved: T,
): Promise<BuiltIssuer> {
	const built = await options.build(resolved);
	const server = createOAuthServer(withSharedFetcher(built));
	if (server.issuer !== resolved.issuer) {
		throw new TypeError(
			'createOAuthIssuers: build must answer options whose issuer is the resolved issuer',
		);
	}
	let endpoints: OAuthEndpoints | undefined;
	return {
		server,
		endpoints() {
			if (endpoints !== undefined) return endpoints;
			const config =
				typeof options.endpoints === 'function'
					? options.endpoints(resolved)
					: options.endpoints;
			if (config === undefined) {
				throw new TypeError(
					'createOAuthIssuers: handle needs the endpoints option (at least consentUrl)',
				);
			}
			endpoints = createOAuthEndpoints(server, config);
			return endpoints;
		},
	};
}
