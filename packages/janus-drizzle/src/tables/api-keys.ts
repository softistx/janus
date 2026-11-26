import { sql } from 'drizzle-orm';
import { index, jsonb, text } from 'drizzle-orm/pg-core';
import { at, key, type TableFactory } from './columns';

/**
 * API keys, the opt-in table of `createDrizzleApiKeys`. The primary key holds
 * the uniqueness of an id (rule 3). No foreign key: the user ids are the
 * core's, as in `sessions`.
 *
 * `secret_hash` is `sha256` of the secret, hex: the secret is never stored.
 * `scopes`, `bound_type`, `bound_id`, `expiry_notified_at` and `replaced_by` are nullable, so
 * a key created without them is a row without them, and adding them to an
 * existing table needs no backfill. `bound_type` and `bound_id` are both set
 * or both null; the partial index serves a bound object's keys only.
 */
export function apiKeysTable(table: TableFactory) {
	return table(
		'api_keys',
		{
			id: key('id').primaryKey(),
			/** Null for a service key, which belongs to its bound object. */
			userId: key('user_id'),
			name: text('name').notNull(),
			secretHash: key('secret_hash').notNull(),
			createdAt: at('created_at').notNull(),
			/** Null for a service key that never expires. */
			expiresAt: at('expires_at'),
			lastUsedAt: at('last_used_at'),
			revokedAt: at('revoked_at'),
			/** What the key may do; null for a key that may do whatever its user may. */
			scopes: text('scopes').array(),
			boundType: key('bound_type'),
			boundId: key('bound_id'),
			/** What the application attached to a service key; null for none. */
			details: jsonb('details').$type<Record<string, unknown>>(),
			/** Null until the expiry notice is recorded. */
			expiryNotifiedAt: at('expiry_notified_at'),
			/** Null until a rotation replaces the key: the id of its successor. */
			replacedBy: key('replaced_by'),
		},
		(t) => [
			/** `listUserApiKeys` in id order; its prefix serves the per-user revoke and delete. */
			index('api_keys_user_id').on(t.userId, t.id),
			/** `listBoundApiKeys` in id order; a key bound to none is not in it. */
			index('api_keys_bound')
				.on(t.boundType, t.boundId, t.id)
				.where(sql`${t.boundType} is not null`),
			/** `deleteExpiredApiKeys` and `listExpiringApiKeys`: PostgreSQL has no TTL. */
			index('api_keys_expires_at').on(t.expiresAt),
		],
	);
}
