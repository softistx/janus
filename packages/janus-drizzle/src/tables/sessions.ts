import { index, text, unique } from 'drizzle-orm/pg-core';
import { at, key, type TableFactory } from './columns';

/**
 * Sessions. No foreign key to the user: deleting a user deletes the user,
 * and the core deletes the sessions next — as it does when they live
 * elsewhere, in Redis.
 */
export function sessionsTable(table: TableFactory) {
	return table(
		'sessions',
		{
			id: key('id').primaryKey(),
			/** `sha256` of the session token. The secret itself is never stored. */
			tokenHash: key('token_hash').notNull(),
			userId: key('user_id').notNull(),
			authenticatedAt: at('authenticated_at').notNull(),
			expiresAt: at('expires_at').notNull(),
			revokedAt: at('revoked_at'),
			createdAt: at('created_at').notNull(),
			/** What the sign-in said of the client, for a list of sessions. Null before it existed. */
			device: text('device'),
			/** Moved when the session is extended. Null before it existed. */
			lastUsedAt: at('last_used_at'),
			/** The RFC 8176 methods proved. Null before it existed. */
			amr: text('amr').array(),
		},
		(t) => [
			unique('sessions_token_hash_unique').on(t.tokenHash),
			index('sessions_user_id').on(t.userId),
			/** `deleteExpiredSessions`: PostgreSQL has no TTL, so the core collects. */
			index('sessions_expires_at').on(t.expiresAt),
		],
	);
}
