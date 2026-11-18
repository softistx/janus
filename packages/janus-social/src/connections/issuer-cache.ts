/**
 * A per-issuer cache of what a lookup found: kept for a time, shared by
 * concurrent callers, and never poisoned by a failure.
 */

import type { Clock } from '@softistx/janus';

/** How long a found value is kept: 1 hour. */
export const ISSUER_TTL_MS = 3_600_000;
/** After a failure, how long a lookup fails fast without a network call: 30 seconds. */
export const FAILURE_COOLDOWN_MS = 30_000;
/** Issuers kept by default. */
export const DEFAULT_MAX_ISSUERS = 500;
/** Unused for this long, an issuer is dropped: 1 hour. */
export const DEFAULT_IDLE_MS = 3_600_000;

/** The `cache` option of the connections. */
export interface IssuerCacheOptions {
	/** Issuers kept; the least recently used goes first. Default 500. */
	readonly max?: number;
	/** Milliseconds an issuer may go unused before it is dropped. Default 1 hour. */
	readonly idleMs?: number;
	/** A lookup still pending after this many milliseconds is not shared any more. */
	readonly pendingMs?: number;
}

interface Entry<V> {
	/** The lookup in flight, then its outcome; concurrent callers share it. */
	readonly pending: Promise<V>;
	state: 'pending' | 'found' | 'failed';
	/** When the lookup ended (found or failed), in clock milliseconds. */
	endedAt: number;
	usedAt: number;
	failure?: unknown;
}

/** The `cache` option the application sets: `max` and `idleMs` only. */
export type IssuerCacheSetting = Pick<IssuerCacheOptions, 'max' | 'idleMs'>;

export interface IssuerCache<V> {
	/**
	 * The value for `issuer`: the kept one, the lookup already in flight, or a
	 * new `load()`. During the cooldown after a failure it throws that same
	 * failure and calls nothing.
	 */
	get(issuer: string, load: () => Promise<V>): Promise<V>;
}

/**
 * An LRU map with an idle limit and no timer: the order of a `Map` is the
 * recency, and an entry unused for `idleMs` is dropped on the next call.
 * The failure is kept 30 s (not the value, which a failure never is), so a
 * down provider is asked once per 30 s rather than once per sign-in.
 */
export function createIssuerCache<V>(
	clock: Clock,
	options: IssuerCacheOptions = {},
): IssuerCache<V> {
	const max = options.max ?? DEFAULT_MAX_ISSUERS;
	const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
	const pendingMs = options.pendingMs ?? Number.POSITIVE_INFINITY;
	const entries = new Map<string, Entry<V>>();
	const now = (): number => clock.now().getTime();

	function start(issuer: string, load: () => Promise<V>, at: number): Entry<V> {
		const entry: Entry<V> = {
			pending: Promise.resolve().then(load),
			state: 'pending',
			endedAt: at,
			usedAt: at,
		};
		entry.pending.then(
			() => {
				entry.state = 'found';
				entry.endedAt = now();
			},
			(failure: unknown) => {
				entry.state = 'failed';
				entry.failure = failure;
				entry.endedAt = now();
			},
		);
		entries.delete(issuer);
		entries.set(issuer, entry);
		for (const oldest of entries.keys()) {
			if (entries.size <= max) break;
			entries.delete(oldest);
		}
		return entry;
	}

	return {
		get(issuer, load) {
			const at = now();
			for (const [key, entry] of entries) {
				if (at - entry.usedAt >= idleMs) entries.delete(key);
			}
			const entry = entries.get(issuer);
			if (entry !== undefined) {
				const age = at - entry.endedAt;
				const usable =
					(entry.state === 'pending' && age < pendingMs) ||
					(entry.state === 'found' && age < ISSUER_TTL_MS) ||
					(entry.state === 'failed' && age < FAILURE_COOLDOWN_MS);
				if (usable) {
					entry.usedAt = at;
					entries.delete(issuer);
					entries.set(issuer, entry);
					return entry.state === 'failed'
						? Promise.reject(entry.failure)
						: entry.pending;
				}
			}
			return start(issuer, load, at).pending;
		},
	};
}
