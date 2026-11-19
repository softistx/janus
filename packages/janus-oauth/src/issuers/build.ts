import {
	createOAuthEndpoints,
	type OAuthEndpoints,
	type OAuthEndpointsOptions,
} from '../http/endpoints';
import { createOAuthServer, type OAuthServer } from '../server/create';
import type { OAuthStore } from '../store/types';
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
	claims: WeakMap<OAuthStore, string>,
	resolved: T,
): Promise<BuiltIssuer> {
	const built = await options.build(resolved);
	const owner = claims.get(built.store);
	if (owner !== undefined && owner !== resolved.issuer) {
		throw new TypeError(
			'createOAuthIssuers: build must answer a store of its own: this store already serves another issuer',
		);
	}
	const created = createOAuthServer(built);
	claims.set(built.store, resolved.issuer);
	if (created.issuer !== resolved.issuer) {
		throw new TypeError(
			'createOAuthIssuers: build must answer options whose issuer is the resolved issuer',
		);
	}
	const server = options.instrument?.(created, resolved) ?? created;
	if (server.issuer !== resolved.issuer) {
		throw new TypeError(
			'createOAuthIssuers: instrument must answer a server of the resolved issuer',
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
			// `handle` exists only when `endpoints` was given, so it is defined here.
			endpoints = createOAuthEndpoints(server, config as OAuthEndpointsOptions);
			return endpoints;
		},
	};
}
