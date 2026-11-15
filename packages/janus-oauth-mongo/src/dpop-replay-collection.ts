import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';

/**
 * The spent DPoP proofs of `createMongoDPoPReplayCache`: `_id` is the key
 * (`replayKey(jkt, jti)`), so the unique index on it is what makes a spend
 * atomic. The TTL index (`expireAfterSeconds: 0`) is storage hygiene only:
 * the monitor runs about every sixty seconds, and a lapsed but unreaped
 * document counts as unused (the adapter compares `expiresAt` itself).
 */
export const oauthDpopReplay = defineCollection({
	name: 'oauthDpopReplay',
	schema: z.object({
		/** `base64url(sha256(jkt:jti))`. */
		_id: z.string(),
		/** When the proof can no longer be replayed: the end of its freshness window. */
		expiresAt: z.date(),
	}),
	indexes: [{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 }],
});
