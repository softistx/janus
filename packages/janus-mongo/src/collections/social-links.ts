import { defineCollection, id } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

/**
 * The linked social accounts, one document each. **Optional in use**: the
 * collection is synced with the rest, and stays empty unless the application
 * configures social sign-in.
 */
export const socialLinks = defineCollection({
	name: 'socialLinks',
	schema: z.object({
		/** A generated `ObjectId`: the key is the pair below, not the id. */
		_id: id(),
		provider: z.string(),
		/** The provider's own identifier, byte for byte: no collation, case-sensitive. */
		accountId: z.string(),
		userId: z.string(),
		email: z.string().nullable(),
		createdAt: at,
	}),
	indexes: [
		/**
		 * One account is linked once: the constraint `insertSocialLink` upserts
		 * against. Binary comparison, the default, so `Abc` and `abc` are two.
		 */
		{
			key: { provider: 1, accountId: 1 },
			name: 'providerAccount',
			unique: true,
		},
		/** `listUserSocialLinks`, `deleteUserSocialLinks`. */
		{ key: { userId: 1 }, name: 'userId' },
	],
});
