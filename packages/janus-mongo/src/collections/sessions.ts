import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

export const sessions = defineCollection({
	name: 'sessions',
	schema: z.object({
		_id: z.string(),
		tokenHash: z.string(),
		userId: z.string(),
		authenticatedAt: at,
		expiresAt: at,
		revokedAt: at.nullable(),
		createdAt: at,
		device: z.string().optional(),
		lastUsedAt: at.optional(),
		amr: z.array(z.string()).optional(),
	}),
	indexes: [
		{
			key: { tokenHash: 1 },
			name: 'tokenHashUnique',
			unique: true,
		},
		{ key: { userId: 1 }, name: 'userId' },
		/**
		 * Storage hygiene, **not** the expiry: MongoDB's TTL monitor runs every
		 * sixty seconds, so a lapsed session stays readable for up to a minute.
		 * The core compares `expiresAt` on every read, which is what expires it.
		 */
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: 0,
		},
	],
});
