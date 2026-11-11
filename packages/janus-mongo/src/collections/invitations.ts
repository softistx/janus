import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

/**
 * How long a lapsed invitation stays in the database before the TTL monitor
 * drops it: 30 days. The grace keeps an expired invitation listable, so an
 * organization sees "expired" rather than an invitation that vanished.
 */
export const INVITATION_GRACE_SECONDS = 30 * 24 * 60 * 60;

export const invitations = defineCollection({
	name: 'invitations',
	schema: z.object({
		/** The id the core minted (a UUIDv7). */
		_id: z.string(),
		scope: z.string(),
		email: z.string(),
		name: z.string(),
		role: z.string(),
		locale: z.string().nullable(),
		/** The application's opaque reference; absent on a document stored before the field existed. */
		ref: z.string().nullable().optional(),
		/** The user type the invitation is for; absent or `null` on a document stored before the field existed. */
		type: z.string().nullable().optional(),
		/** `sha256` of the code, hex. The code itself is never stored. */
		codeHash: z.string(),
		/** The inviter, or `null` for an invitation the system issued. */
		invitedBy: z.string().nullable(),
		status: z.enum(['pending', 'accepted', 'revoked']),
		version: z.number().int(),
		createdAt: at,
		updatedAt: at,
		expiresAt: at,
		acceptedBy: z.string().nullable(),
		acceptedAt: at.nullable(),
		revokedAt: at.nullable(),
		/** Who revoked it; absent on a document stored before the field existed. */
		revokedBy: z.string().nullable().optional(),
		/** Who sent it again last; absent on a document stored before the field existed. */
		resentBy: z.string().nullable().optional(),
	}),
	indexes: [
		/** A code hash is unique across the store: it is how an invitation is found by its code. */
		{ key: { codeHash: 1 }, name: 'codeHashUnique', unique: true },
		/**
		 * One pending invitation per scope and address: a constraint, never a
		 * read followed by a write. Accepted and revoked invitations are out of
		 * the index, so an address can be invited again.
		 */
		{
			key: { scope: 1, email: 1 },
			name: 'pendingUnique',
			unique: true,
			partialFilterExpression: { status: 'pending' },
		},
		/** `listScopeInvitations` of one status reads this one in `_id` order; its `{ scope, status }` prefix serves `countPendingInvitations`. */
		{ key: { scope: 1, status: 1, _id: 1 }, name: 'scopeStatus' },
		/**
		 * Serves the unfiltered `_id`-ordered listing, which `scopeStatus` cannot
		 * without a merge sort; its `scope` prefix, like `pendingUnique`'s and
		 * `scopeStatus`'s, serves `deleteScopeInvitations`.
		 */
		{ key: { scope: 1, _id: 1 }, name: 'scope' },
		/** `listScopeInvitations` and `countScopeInvitations` of one ref, in `_id` order (either way). */
		{ key: { scope: 1, ref: 1, _id: 1 }, name: 'scopeRef' },
		/**
		 * Storage hygiene, **not** the expiry: dropped `INVITATION_GRACE_SECONDS`
		 * after `expiresAt`. The core compares `expiresAt` on every read.
		 */
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: INVITATION_GRACE_SECONDS,
		},
	],
});
