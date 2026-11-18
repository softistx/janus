import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './shared';

export const tokens = defineCollection({
	name: 'tokens',
	schema: z.object({
		/** The token's `sha256`. Unique by construction, so it is the key itself. */
		_id: z.string(),
		kind: z.enum([
			'verifyEmail',
			'resetPassword',
			'secondFactor',
			'signInCode',
			'magicLink',
			'stepUp',
			'changeEmail',
			'socialFlow',
			'passkeyRegistration',
		]),
		userId: z.string(),
		address: z.string(),
		/** Absent on a token written before 0.3 — read as `null` and `0`. */
		codeHash: z.string().nullable().optional(),
		attempts: z.int().nonnegative().optional(),
		/** A second-factor challenge's first-factor methods. Absent otherwise. */
		amr: z.array(z.string()).optional(),
		expiresAt: at,
		spentAt: at.nullable(),
		createdAt: at,
	}),
	indexes: [
		// The same hygiene as sessions'. A token the monitor dropped is answered
		// `null`, which the port allows: a lapsed token is refused either way.
		{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 },
		/** `deleteUserTokens` reads one user's tokens. */
		{ key: { userId: 1 }, name: 'userId' },
	],
});
