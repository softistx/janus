/**
 * `@softistx/janus-redis` — the Redis adapter for `@softistx/janus`, on
 * `@softistx/redis`.
 *
 * Implements the `sessions` and `tokens` slots of the `@softistx/janus` store
 * port: the two read on every request, and ephemeral by construction, so
 * Redis expires them itself. Users stay in another adapter. It defines **no
 * error class**: every failure is `@softistx/janus`'s own `StoreFailure`.
 */

export {
	createRedisStores,
	type RedisStores,
	type RedisStoresOptions,
} from './stores';
