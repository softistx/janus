/**
 * `oidcConnections`: the facade that turns the application's stored
 * connections into providers for the core's `social.resolveProvider`.
 */

import type { Clock, SocialProvider } from '@softistx/janus';
import { providerError } from '../failure';
import type { SocialFetch } from '../options';
import { checkConnection } from './check';
import { normalizeDomain } from './domain';
import type { GuardedFetchOptions } from './guarded-fetch';
import type { IssuerCacheSetting } from './issuer-cache';
import { connectionProvider } from './provider';
import { connectionServers } from './server';
import type { ConnectionSource, OidcConnection } from './types';
import type { AllowUrl } from './url-policy';
import { checkOptions } from './wiring';

const PROVIDER_NAME = /^[a-z][a-z0-9-]{0,31}$/; // the core's pattern (resolve-social.ts)

export interface OidcConnectionsOptions {
	/** Where the connections live: the application's own table. */
	readonly source: ConnectionSource;
	/**
	 * The callback URL registered with every identity provider; the same for
	 * all connections. `https`, or `http` on a loopback host.
	 */
	readonly redirectUri: string;
	/** The `fetch` to call once a request passes the URL guard; the global one when absent. */
	readonly fetch?: SocialFetch;
	/** Milliseconds per request, body included. Default 10 000. */
	readonly timeout?: number;
	/** Narrows the URL policy (a host allow-list, say); it can never widen it. */
	readonly allowUrl?: AllowUrl;
	/** The discovery cache: issuers kept (default 500) and idle milliseconds (default 1 hour). */
	readonly cache?: IssuerCacheSetting;
	/**
	 * The time of the discovery cache, and nothing else. The ID token's `exp`
	 * and `nbf` are checked by oauth4webapi on the system clock, so a fixed
	 * clock here never moves them.
	 */
	readonly clock?: Clock;
}

export interface OidcConnections {
	/**
	 * Answers the provider of connection `name`, for `social.resolveProvider`.
	 * `null` when the source has no such connection. A failure of the source
	 * propagates untouched; a stored record that fails `checkConnection` (or
	 * whose `id` is not `name`) is `PROVIDER_ERROR` with the reason `'refused'`
	 * and one process warning naming the id, never a value.
	 */
	resolve(name: string): Promise<SocialProvider | null>;
	/**
	 * Home-realm discovery: the id of the connection that owns the domain of
	 * `email`, or `null` (unknown domain, or not an address).
	 */
	forEmail(email: string): Promise<string | null>;
	/** Drops the provider kept for `id`; the next `resolve` rebuilds it. */
	forget(id: string): void;
}

interface Kept {
	readonly version: string;
	readonly provider: SocialProvider;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

/** What a record's cache entry is versioned by: `revision` and `issuer` (D8). */
function versionOf(record: unknown): string | null {
	if (!isObject(record)) return null;
	const { revision, issuer } = record;
	return (typeof revision === 'string' || typeof revision === 'number') &&
		typeof issuer === 'string'
		? JSON.stringify([revision, issuer])
		: null;
}

/** The refusal of a stored record: one warning naming the id, then `PROVIDER_ERROR`. */
function refuse(id: string) {
	process.emitWarning(
		`oidcConnections: the stored connection "${id}" is malformed and is refused`,
		{ code: 'JANUS_SOCIAL_CONNECTION_REFUSED' },
	);
	return providerError('the connection', 'refused');
}

/** The facade, with the DNS resolver of the guard replaceable (specs only). */
export function createConnections(
	options: OidcConnectionsOptions,
	resolveHost?: GuardedFetchOptions['resolveHost'],
): OidcConnections {
	checkOptions(options);
	const { source } = options;
	const servers = connectionServers({
		...(options.fetch === undefined ? {} : { fetch: options.fetch }),
		...(options.timeout === undefined ? {} : { timeout: options.timeout }),
		...(options.allowUrl === undefined ? {} : { allowUrl: options.allowUrl }),
		...(options.cache === undefined ? {} : { cache: options.cache }),
		...(options.clock === undefined ? {} : { clock: options.clock }),
		...(resolveHost === undefined ? {} : { resolveHost }),
	});
	const wiring = {
		servers,
		redirectUri: options.redirectUri,
		fetch: options.fetch,
		timeout: options.timeout,
	};
	const kept = new Map<string, Kept>();

	function build(name: string, stored: unknown): SocialProvider {
		let record: OidcConnection;
		let provider: SocialProvider;
		try {
			record = checkConnection(stored);
			if (record.id !== name) throw new TypeError('id mismatch');
			provider = connectionProvider(record, wiring);
		} catch {
			throw refuse(name);
		}
		const version = versionOf(record);
		if (version !== null) kept.set(name, { version, provider });
		return provider;
	}

	return {
		async resolve(name) {
			const stored = await source.findConnection(name);
			if (stored === null) {
				kept.delete(name);
				return null;
			}
			if (!isObject(stored) || stored['id'] !== name) throw refuse(name);
			const version = versionOf(stored);
			const hit = kept.get(name);
			if (hit !== undefined && version === hit.version) return hit.provider;
			return build(name, stored);
		},
		async forEmail(email) {
			if (typeof email !== 'string') return null;
			const address = email.trim();
			const at = address.indexOf('@');
			if (at < 1 || at !== address.lastIndexOf('@')) return null;
			const domain = normalizeDomain(address.slice(at + 1));
			if (domain === null) return null;
			const found = await source.findConnectionByDomain(domain);
			return isObject(found) &&
				typeof found['id'] === 'string' &&
				PROVIDER_NAME.test(found['id'])
				? found['id']
				: null;
		},
		forget: (id) => void kept.delete(id),
	};
}

/**
 * The connections of an application as providers: wire `resolve` into the
 * core's `social.resolveProvider`, and use `forEmail` to send a visitor to
 * their company's sign-in. Throws a `TypeError` at construction for a bad
 * option, never later.
 */
export function oidcConnections(
	options: OidcConnectionsOptions,
): OidcConnections {
	return createConnections(options);
}
