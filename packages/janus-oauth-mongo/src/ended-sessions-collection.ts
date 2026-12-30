import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';

/** A tombstone as the store writes it; the partitioned layout adds `partition`. */
export type EndedSessionDocument = Record<'_id', string> & {
	expiresAt: Date;
};

/**
 * The tombstones of `revokeSession`: one per ended sign-in session, `_id` the
 * `sid`. A writer that stored a record the sweep missed finds it here. The TTL
 * index (`expireAfterSeconds: 0`) is storage hygiene only: `isSessionRevoked`
 * compares `expiresAt` itself.
 */
export const oauthEndedSessions = defineCollection({
	name: 'oauthEndedSessions',
	schema: z.object({
		/** The `sid`. */
		_id: z.string(),
		/** When the tombstone lapses: the latest `until` any call gave. */
		expiresAt: z.date(),
	}),
	indexes: [{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 }],
});
