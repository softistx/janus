/**
 * `@softistx/janus-drizzle` — the PostgreSQL adapter for `@softistx/janus`, on
 * Drizzle and `@softistx/drizzle`.
 *
 * Implements the stores of the `@softistx/janus` store port (the three required, and the optional `socialLinks` and `passkeys`), and the
 * relation store of `@softistx/janus/permissions`, over one database. The tables
 * are exported for the application's own drizzle-kit migrations. It defines
 * **no error class**: every refusal is `@softistx/janus`'s own, from the peer the
 * application installed, so `instanceof` holds across the two packages.
 */

export { createDrizzleAdapter, type DrizzleAdapter } from './adapter';
export { createDrizzleApiKeys } from './api-keys';
export { createDrizzleInvitations } from './invitations';
export { createDrizzleRelations } from './relations';
export { createDrizzleStores } from './stores';
export {
	type DrizzleAdapterOptions,
	defineJanusTables,
	type JanusTables,
	type JanusTablesOptions,
} from './tables';
