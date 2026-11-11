import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';

const at = z.date();

const jwk = z.object({
	kty: z.enum(['EC', 'OKP']),
	crv: z.enum(['P-256', 'Ed25519']),
	x: z.string(),
	y: z.string().optional(),
	kid: z.string(),
	alg: z.enum(['ES256', 'EdDSA']),
	use: z.literal('sig'),
});

/**
 * The signing keys of `createMongoSigningKeys`. **The private JWK is never a
 * field**: `sealed` is its AES-GCM ciphertext, so no `d` (nor any other
 * private member) is stored in the clear. The public JWK is public.
 */
export const oauthSigningKeys = defineCollection({
	name: 'oauthSigningKeys',
	schema: z.object({
		/** `JSON.stringify([partition, kid])`, so no two partitions share an id. */
		_id: z.string(),
		partition: z.string(),
		kid: z.string(),
		alg: z.enum(['ES256', 'EdDSA']),
		status: z.enum(['current', 'next', 'retired']),
		/** Equal to `status` while `current` or `next`, `null` once retired: what the unique index holds to one of each per partition. */
		slot: z.enum(['current', 'next']).nullable(),
		publicJwk: jwk,
		/** The private JWK, encrypted: base64url `iv` (12 bytes) and `data` (ciphertext and tag). */
		sealed: z.object({ iv: z.string(), data: z.string() }),
		createdAt: at,
		activateAt: at,
		activatedAt: at.nullable(),
		retiredAt: at.nullable(),
		publishUntil: at.nullable(),
	}),
	indexes: [
		/** `findKeys` reads a partition's standing keys; `findCurrentKey` one of them by status. */
		{ key: { partition: 1, status: 1 }, name: 'partitionStatus' },
		/** At most one `current` and one `next` key per partition: what makes `insertKey` atomic. */
		{
			key: { partition: 1, slot: 1 },
			name: 'partitionSlotUnique',
			unique: true,
			partialFilterExpression: { slot: { $type: 'string' } },
		},
		/**
		 * Drops a retired key once its `publishUntil` has passed. Storage
		 * hygiene, not the expiry: `findKeys` and `findPublicKeys` compare
		 * `publishUntil` on every read. `current` and `next` keys hold `null`
		 * there, which a TTL index never expires.
		 */
		{
			key: { publishUntil: 1 },
			name: 'publishUntilExpiry',
			expireAfterSeconds: 0,
		},
	],
});
