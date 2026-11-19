import type { Clock, Duration } from '@softistx/janus';
import type { OAuthEndpointsOptions } from '../http/endpoints';
import type { OAuthServer } from '../server/create';
import type { OAuthServerOptions } from '../server/options';

/** What `resolve` answers for a request: the issuer it is for, and a version that changes when its options do. */
export interface OAuthIssuerKey {
	/** The issuer identifier: the cache key, and it must equal `build()`'s `issuer`. */
	readonly issuer: string;
	/** Any string that differs whenever the issuer's configuration does (an `updatedAt`, a revision). A different one rebuilds the server. */
	readonly version: string;
}

/** How many built servers are kept, and for how long. */
export interface OAuthIssuersCache {
	/** The most servers kept; the least recently used goes first. Default `100`. */
	readonly max?: number;
	/** A server not used for this long is dropped on the next access. Default `'1h'`. */
	readonly idle?: Duration;
}

export interface OAuthIssuersOptions<T extends OAuthIssuerKey> {
	/**
	 * Which issuer a request is for, as plain data and cheap (a lookup by host,
	 * which the application may cache itself): `null` answers 404. Reads the
	 * `Host` header, or whatever the application trusts; janus reads no
	 * forwarded header. A failure rejects.
	 */
	readonly resolve: (request: Request) => Promise<T | null> | T | null;
	/**
	 * The server options of one issuer. Called only on a cache miss or when the
	 * `version` changed, and once for concurrent misses. A failure rejects and
	 * is not cached.
	 */
	readonly build: (
		resolved: T,
	) => Promise<OAuthServerOptions> | OAuthServerOptions;
	/**
	 * The HTTP endpoints' options (`consentUrl` is required by
	 * `createOAuthEndpoints`), or a function of the resolved issuer. Given, the
	 * result has `handle`; omitted, it has `serverFor` and `evict` only.
	 */
	readonly endpoints?:
		| OAuthEndpointsOptions
		| ((resolved: T) => OAuthEndpointsOptions);
	/**
	 * Wraps each built server before it is cached and used, once per build —
	 * `(server) => instrumentOAuth(server)` from `@softistx/janus-telemetry`
	 * traces every issuer. It must answer a server of the same issuer; the
	 * wrapped one is what `serverFor` and `handle` use.
	 */
	readonly instrument?: (server: OAuthServer, resolved: T) => OAuthServer;
	readonly cache?: OAuthIssuersCache;
	/** Default: the system clock. A spec injects `fixedClock()` to move the idle time. */
	readonly clock?: Clock;
}

/** The options with `endpoints` given, which is what adds `handle`. */
export type OAuthIssuersWithEndpoints<T extends OAuthIssuerKey> =
	OAuthIssuersOptions<T> & {
		readonly endpoints: NonNullable<OAuthIssuersOptions<T>['endpoints']>;
	};

export interface OAuthIssuers {
	/** Resolves the request's issuer and routes it to that issuer's endpoints: 404 for no issuer or no such route. */
	handle(request: Request): Promise<Response>;
	/** The request's server, built or cached, or `null` when `resolve` answered `null`. */
	serverFor(request: Request): Promise<OAuthServer | null>;
	/** Drops one issuer's server so the next request builds it again. Unknown: nothing. */
	evict(issuer: string): void;
}
