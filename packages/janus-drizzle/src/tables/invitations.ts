import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	text,
	uniqueIndex,
} from 'drizzle-orm/pg-core';
import { at, key, type TableFactory } from './columns';

/** The primary key's name, so a violation of it is told from the others. */
export const INVITATIONS_PKEY = 'invitations_pkey';

/** The name of the partial unique index: how the store tells it from `code_hash`'s. */
export const INVITATIONS_PENDING_INDEX = 'invitations_pending';

/**
 * **The uniqueness of an invitation** (rule 3), held by constraints and never
 * by a read before a write: the primary key (`id`), a unique `code_hash` (the
 * hash of a 32-byte code, so one hash finds one invitation), and a **partial
 * unique index** on `(scope, email) where status = 'pending'` — one pending
 * invitation per scope and address. Every identifier column is `collate "C"`,
 * so `Acme` and `acme` are two scopes and an address is compared as stored.
 * No foreign key: the user ids are the core's.
 */
export function invitationsTable(table: TableFactory) {
	return table(
		'invitations',
		{
			id: key('id').notNull(),
			scope: key('scope').notNull(),
			email: key('email').notNull(),
			name: text('name').notNull(),
			role: text('role').notNull(),
			locale: text('locale'),
			/** The application's opaque reference; nullable, so adding it needs no backfill. */
			ref: key('ref'),
			/** The user type the invitation is for; nullable, so adding it needs no backfill. */
			type: key('type'),
			codeHash: key('code_hash').notNull(),
			/** Nullable: an invitation the system issued has no inviter. */
			invitedBy: key('invited_by'),
			status: text('status', {
				enum: ['pending', 'accepted', 'revoked'],
			}).notNull(),
			version: integer('version').notNull(),
			createdAt: at('created_at').notNull(),
			updatedAt: at('updated_at').notNull(),
			expiresAt: at('expires_at').notNull(),
			acceptedBy: key('accepted_by'),
			acceptedAt: at('accepted_at'),
			revokedAt: at('revoked_at'),
			/** Who revoked it; nullable, so adding it needs no backfill. */
			revokedBy: key('revoked_by'),
			/** Who sent it again last; nullable, so adding it needs no backfill. */
			resentBy: key('resent_by'),
		},
		(t) => [
			primaryKey({ name: INVITATIONS_PKEY, columns: [t.id] }),
			check(
				'invitations_status',
				sql`${t.status} in ('pending', 'accepted', 'revoked')`,
			),
			check('invitations_version', sql`${t.version} >= 0`),
			uniqueIndex('invitations_code_hash').on(t.codeHash),
			uniqueIndex(INVITATIONS_PENDING_INDEX)
				.on(t.scope, t.email)
				.where(sql`${t.status} = 'pending'`),
			/** `listScopeInvitations`: a scope's page in id order. */
			index('invitations_scope_id').on(t.scope, t.id),
			/** `listScopeInvitations` and `countScopeInvitations` of one ref. */
			index('invitations_scope_ref_id').on(t.scope, t.ref, t.id),
			/** `deleteExpiredInvitations`: PostgreSQL has no TTL. */
			index('invitations_expires_at').on(t.expiresAt),
		],
	);
}
