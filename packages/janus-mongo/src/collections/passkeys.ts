import { defineCollection, id } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

/**
 * The registered passkeys (WebAuthn credentials), one document each.
 * **Optional in use**: the collection is synced with the rest, and stays empty
 * unless the application enables passkeys.
 */
export const passkeys = defineCollection({
	name: 'passkeys',
	schema: z.object({
		/** A generated `ObjectId`: the key is the credential id, not the id. */
		_id: id(),
		/** The authenticator's credential id, base64url, byte for byte. */
		credentialId: z.string(),
		userId: z.string(),
		/** The relying party id it was registered under; absent means the instance's `passkeys.rpId`. */
		rpId: z.string().optional(),
		/** The WebAuthn user handle (base64url) it was created with; absent means the one derived from `userId`. */
		userHandle: z.string().optional(),
		/** The COSE public key, base64url, written verbatim: a re-encoded key no longer verifies. */
		publicKey: z.string(),
		counter: z.int().nonnegative(),
		transports: z.array(z.string()),
		aaguid: z.string(),
		backupEligible: z.boolean(),
		backedUp: z.boolean(),
		name: z.string(),
		createdAt: at,
		lastUsedAt: at.nullable(),
	}),
	indexes: [
		/**
		 * One credential is registered once: the constraint `insertPasskey`
		 * upserts against. Binary comparison, the default, so `Abc` and `abc`
		 * are two.
		 */
		{ key: { credentialId: 1 }, name: 'credentialIdUnique', unique: true },
		/** `listUserPasskeys`, `deleteUserPasskeys`. */
		{ key: { userId: 1 }, name: 'userId' },
	],
});
