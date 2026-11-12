import type { Clock } from '../../time/clock';
import type { Duration } from '../../time/duration';

/** What `resolve` answers for a request: the issuer it is for, and a version that changes when its configuration does. */
export interface JanusIssuerKey {
	/** The issuer's name (a tenant id, a host): the cache key. */
	readonly issuer: string;
	/** Any string that differs whenever the issuer's configuration does (an `updatedAt`, a revision). A different one rebuilds the instance. */
	readonly version: string;
}

/** How many built instances are kept, and for how long. */
export interface JanusIssuersCache {
	/** The most instances kept; the least recently used goes first. Default `100`. */
	readonly max?: number;
	/** An instance not used for this long is dropped on the next access. Default `'1h'`. */
	readonly idle?: Duration;
}

/**
 * `A` is whatever `build` answers, normally `janus({...})`, and the type
 * `forRequest` hands back: nothing is widened.
 */
export interface JanusIssuersOptions<T extends JanusIssuerKey, A> {
	/**
	 * Which issuer a request is for, as plain data and cheap (a lookup by host,
	 * which the application may cache itself): `null` means no such issuer.
	 * Reads the `Host` header, or whatever the application trusts; janus reads
	 * no forwarded header. A failure rejects, and is never read as `null`.
	 */
	readonly resolve: (request: Request) => Promise<T | null> | T | null;
	/**
	 * Builds one issuer's instance, normally `janus({...})` with its own store.
	 * Called only on a cache miss or when the `version` changed, and once for
	 * concurrent misses. A failure rejects and is not cached.
	 */
	readonly build: (resolved: T) => Promise<A> | A;
	readonly cache?: JanusIssuersCache;
	/** Default: the system clock. A spec injects `fixedClock()` to move the idle time. */
	readonly clock?: Clock;
}

export interface JanusIssuers<A> {
	/** The request's instance, built or cached, or `null` when `resolve` answered `null`. */
	forRequest(request: Request): Promise<A | null>;
	/** Drops one issuer's instance so the next request builds it again. Unknown: nothing. */
	evict(issuer: string): void;
}
