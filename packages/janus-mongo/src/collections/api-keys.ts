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
		/** `null` for a service key, which belongs to its `bound` object. */
		userId: z.string().nullable(),
		name: z.string(),
		/** `sha256` of the secret, hex. The secret itself is never stored. */
		secretHash: z.string(),
		createdAt: at,
		/** `null` for a service key that never expires; the TTL index skips it. */
		expiresAt: at.nullable(),
		lastUsedAt: at.nullable(),
		revokedAt: at.nullable(),
		/** What the key may do, as the application names it; absent on an unscoped key. */
		scopes: z.array(z.string()).optional(),
		/** The one object the key acts for; absent on a key bound to none. */
		bound: z.object({ type: z.string(), id: z.string() }).optional(),
		/** What the application attached to a service key; absent otherwise. */
		details: z.record(z.string(), z.unknown()).optional(),
		/** When the expiry notice was recorded; absent until it is. */
		expiryNotifiedAt: at.optional(),
		/** The id of the key that replaced this one in a rotation; absent until it is. */
		replacedBy: z.string().optional(),
	}),
	indexes: [
		/** `listUserApiKeys` reads one user's keys in `_id` order; its prefix serves the per-user revoke and delete. */
		{ key: { userId: 1, _id: 1 }, name: 'userId' },
		/**
		 * `listBoundApiKeys` reads one object's keys in `_id` order; its prefix
		 * serves `revokeBoundApiKeys`. Partial: a key bound to none is not in it,
		 * so unbound keys cost the index nothing.
		 */
		{
			key: { 'bound.type': 1, 'bound.id': 1, _id: 1 },
			name: 'bound',
			partialFilterExpression: { 'bound.type': { $exists: true } },
		},
		/**
		 * Storage hygiene, **not** the expiry: dropped `API_KEY_GRACE_SECONDS`
		 * after `expiresAt`, by a monitor that runs every sixty seconds. The
		 * core compares `expiresAt` on every read, which is what expires a key.
		 * Its range also serves `listExpiringApiKeys`, whose window is short.
		 */
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: API_KEY_GRACE_SECONDS,
		},
	],
});

/** The five definitions, in the order `syncMongoStores` syncs them. */
