/**
 * `oidcConnections`: the facade that turns the application's stored
 * connections into providers for the core's `social.resolveProvider`.
 */

import type { Clock, SocialProvider } from '@softistx/janus';
import { providerError } from '../failure';
import type { SocialFetch } from '../options';
import { bindCallback } from './callback';
import { checkConnection, isObject, PROVIDER_NAME } from './check';
import { domainOfEmail } from './domain';
import type { ResolveHost } from './guarded-fetch';
import type { IssuerCacheSetting } from './issuer-cache';
import { connectionProvider } from './provider';
import { connectionServers } from './server';
import type { ConnectionSource, OidcConnection } from './types';
import type { AllowUrl } from './url-policy';
import { checkOptions, redirectUriOf } from './wiring';

export interface OidcConnectionsOptions {
	/** Where the connections live: the application's own table. */
	readonly source: ConnectionSource;
	/**
	 * The callback URL registered with the identity providers: `https`, or
	 * `http` on a loopback host.
	 *
	 * - A string: one URL for every connection.
	 * - A function of the checked record: a URL per connection
	 *   (`.../sso/${connection.id}/callback`), which stops an identity
	 *   provider mix-up. The callback route must then bind what it received
	 *   to the connection its URL names, with `callback(id, parameters)`: a
	 *   callback that is not bound to the flow's connection is refused. A
	 *   bad answer is a `TypeError` at `resolve`.
	 */
	readonly redirectUri: string | ((connection: OidcConnection) => string);
	/**
	 * The `fetch` to call once a request passes the URL guard; the global one
	 * when absent. It must honour `init.redirect` (the guard sends `'manual'`
	 * and refuses any 3xx) and `init.signal` (the guard's timeout).
	 */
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
	/**
	 * Resolves a host to all its addresses, for the URL guard that checks
	 * every address before a request. Default: `node:dns/promises`
	 * `lookup(host, { all: true })`. Give a fake in specs so discovery
	 * needs no real DNS and no global mock of `node:dns/promises`; the
	 * addresses it answers are still checked by the policy.
	 */
	readonly resolveHost?: ResolveHost;
}

export interface OidcConnections {
	/**
	 * Answers the provider of connection `name`, for `social.resolveProvider`.
	 * `null` when `name` is not a provider name (it never reaches the source) or
	 * the source has no such connection. A failure of the source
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
	/**
	 * Binds a callback to the connection whose callback URL received it: a
	 * copy of `callback` to give `social.complete`. A provider of this
	 * package refuses a callback bound to another connection, before any
	 * request (`PROVIDER_ERROR`, reason `'refused'`); with a `redirectUri`
	 * function it refuses an unbound one too. `id` is the connection the
	 * **URL** names, never one read from the flow. Throws a `TypeError` for
	 * an `id` that is not a provider name or a `callback` that is not a
	 * `URLSearchParams`.
	 */
	callback(id: string, callback: URLSearchParams): URLSearchParams;
	/**
	 * Whether the issuer's discovery document advertises the `iss` response
	 * parameter (`authorization_response_iss_parameter_supported`, RFC 9207):
	 * such a connection can be stored with `requireIssParameter: true`. Reads
	 * the document through the same guard and cache as a sign-in; an issuer
	 * that cannot be read is `PROVIDER_ERROR`, never `false`.
	 */
	advertisesIssParameter(
		connection: Pick<OidcConnection, 'issuer'>,
	): Promise<boolean>;
}

/** The facade. `resolveHost` as a second argument is kept for older specs; the option wins. */
export function createConnections(
	options: OidcConnectionsOptions,
	resolveHostArgument?: ResolveHost,
): OidcConnections {
	checkOptions(options);
	const { source } = options;
	const resolveHost = options.resolveHost ?? resolveHostArgument;
	const servers = connectionServers({
		...(options.fetch === undefined ? {} : { fetch: options.fetch }),
		...(options.timeout === undefined ? {} : { timeout: options.timeout }),
		...(options.allowUrl === undefined ? {} : { allowUrl: options.allowUrl }),
		...(options.cache === undefined ? {} : { cache: options.cache }),
		...(options.clock === undefined ? {} : { clock: options.clock }),
		...(resolveHost === undefined ? {} : { resolveHost }),
	});
	const { redirectUri } = options;
	const boundCallback = typeof redirectUri === 'function';
	/** Ids whose refusal was already warned about, until they resolve fine. */
	const warned = new Set<string>();

	function refuse(id: string) {
		if (!warned.has(id)) {
			warned.add(id);
			process.emitWarning(
				`oidcConnections: the stored connection "${id}" is malformed and is refused`,
				{ code: 'JANUS_SOCIAL_CONNECTION_REFUSED' },
			);
		}
		return providerError('the connection', 'refused');
	}

	return {
		async resolve(name) {
			if (typeof name !== 'string' || !PROVIDER_NAME.test(name)) return null;
			const stored = await source.findConnection(name);
			if (stored === null) {
				warned.delete(name);
				return null;
			}
			let record: OidcConnection;
			try {
				record = checkConnection(stored);
				if (record.id !== name) throw new TypeError('id mismatch');
			} catch {
				throw refuse(name);
			}
			// The application's own function: its bad answer is a wiring fault, not a malformed record.
			const wiring = {
				servers,
				redirectUri: redirectUriOf(redirectUri, record),
				boundCallback,
			};
			let provider: SocialProvider;
			try {
				provider = connectionProvider(record, wiring);
			} catch {
				throw refuse(name);
			}
			warned.delete(name);
			return provider;
		},
		async forEmail(email) {
			if (typeof email !== 'string') return null;
			const domain = domainOfEmail(email);
			if (domain === null) return null;
			const found = await source.findConnectionByDomain(domain);
			return isObject(found) &&
				typeof found['id'] === 'string' &&
				PROVIDER_NAME.test(found['id'])
				? found['id']
				: null;
		},
		callback: bindCallback,
		async advertisesIssParameter(connection) {
			const { as } = await servers({ issuer: connection?.issuer });
			return as.authorization_response_iss_parameter_supported === true;
		},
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
