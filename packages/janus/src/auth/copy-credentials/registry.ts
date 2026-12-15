/**
 * Which `Context` an `auth` object was built over. `copyCredentials` is
 * handed two `auth` objects and needs what is behind them — the sealing keys,
 * the hasher, the stores — which the public surface never exposes. A
 * `WeakMap` keyed on the surface keeps that link without a property anyone
 * could read, copy or forge, and without keeping a discarded instance alive.
 */

import type { Context } from '../context';
import type { JanusStores } from '../port/types';

/** A context, with the store the application opened (the guarded one is per instance). */
export interface Registered {
	readonly context: Context;
	/** The store as the application passed it: two instances over one store share it. */
	readonly store: JanusStores;
}

const registry = new WeakMap<object, Registered>();

/** Called once by `janus()`, with the surface it answers. */
export function register(surface: object, entry: Registered): void {
	registry.set(surface, entry);
}

/** What `auth` was built over, or `undefined` for anything `janus()` did not answer. */
export function registered(auth: unknown): Registered | undefined {
	return typeof auth === 'object' && auth !== null
		? registry.get(auth)
		: undefined;
}
