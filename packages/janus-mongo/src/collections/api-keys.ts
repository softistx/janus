import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

/**
 * How long a lapsed API key stays in the database before the TTL monitor
 * drops it: 30 days. The grace keeps a key that just expired listable — an
 * owner sees "expired" rather than a key that vanished — and lets support
 * answer "why was my key refused" after the fact.
 */
export const API_KEY_GRACE_SECONDS = 30 * 24 * 60 * 60;

export const apiKeys = defineCollection({
	name: 'apiKeys',
	schema: z.object({
		/** The id the core minted (a UUIDv7, hyphenated, 36 characters), the id in the token. */
		_id: z.string(),
		userId: z.string(),
		name: z.string(),
		/** `sha256` of the secret, hex. The secret itself is never stored. */
		secretHash: z.string(),
		createdAt: at,
		expiresAt: at,
		lastUsedAt: at.nullable(),
		revokedAt: at.nullable(),
	}),
	indexes: [
		/** `listUserApiKeys` reads one user's keys in `_id` order; its prefix serves the per-user revoke and delete. */
		{ key: { userId: 1, _id: 1 }, name: 'userId' },
		/**
		 * Storage hygiene, **not** the expiry: dropped `API_KEY_GRACE_SECONDS`
		 * after `expiresAt`, by a monitor that runs every sixty seconds. The
		 * core compares `expiresAt` on every read, which is what expires a key.
		 */
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: API_KEY_GRACE_SECONDS,
		},
	],
});

/** The five definitions, in the order `syncMongoStores` syncs them. */
