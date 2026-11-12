import type { Clock } from '../../time/clock';

interface Entry<V> {
	readonly version: string;
	readonly value: V;
	usedAt: number;
}

export interface IssuerCache<V> {
	/** The value kept for this issuer at this version (and marks it used), or `undefined`. */
	get(issuer: string, version: string): V | undefined;
	/** Keeps a value, replacing the issuer's entry, and drops the least recently used past `max`. */
	set(issuer: string, version: string, value: V): void;
	/** Drops the issuer's entry, only if it still holds `value` when one is given. */
	delete(issuer: string, value?: V): void;
}

export interface IssuerCacheOptions {
	readonly max: number;
	readonly idleMs: number;
	readonly clock: Clock;
}

/**
 * An LRU map with an idle limit, without a timer: the order of a `Map` is
 * the recency, and an entry unused for `idleMs` is dropped when it is next
 * looked up or when another is added.
 */
export function createIssuerCache<V>(
	options: IssuerCacheOptions,
): IssuerCache<V> {
	const entries = new Map<string, Entry<V>>();
	const now = (): number => options.clock.now().getTime();
	const expire = (at: number): void => {
		for (const [issuer, entry] of entries) {
			if (at - entry.usedAt >= options.idleMs) entries.delete(issuer);
		}
	};
	return {
		get(issuer, version) {
			const at = now();
			expire(at);
			const entry = entries.get(issuer);
			if (entry === undefined || entry.version !== version) return undefined;
			entry.usedAt = at;
			entries.delete(issuer);
			entries.set(issuer, entry);
			return entry.value;
		},
		set(issuer, version, value) {
			const at = now();
			expire(at);
			entries.delete(issuer);
			entries.set(issuer, { version, value, usedAt: at });
			for (const oldest of entries.keys()) {
				if (entries.size <= options.max) break;
				entries.delete(oldest);
			}
		},
		delete(issuer, value) {
			const entry = entries.get(issuer);
			if (
				entry !== undefined &&
				(value === undefined || entry.value === value)
			) {
				entries.delete(issuer);
			}
		},
	};
}
