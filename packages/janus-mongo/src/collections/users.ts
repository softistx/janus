import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at, jsonObject } from './shared';

export const users = defineCollection({
	name: 'users',
	schema: z.object({
		/** The UUIDv7 the core minted. A string, never an `ObjectId`: the store mints nothing. */
		_id: z.string(),
		type: z.string(),
		schemaVersion: z.string(),
		active: z.boolean(),
		fields: jsonObject,
		logins: z.array(z.string()),
		password: z.object({ hash: z.string(), updatedAt: at }).nullable(),
		/**
		 * Absent on a user written before 0.3 — read as `null`, so no
		 * migration is needed.
		 */
		secondFactor: z
			.object({
				method: z.literal('totp'),
				secret: z.string(),
				confirmedAt: at.nullable(),
				lastStep: z.int().nonnegative().nullable(),
				/**
				 * The recovery codes' keyed hashes, in order. Absent on a factor
				 * written before 0.5 — read as `[]`, so no migration is needed.
				 */
				recoveryCodes: z.array(z.string()).optional(),
			})
			.nullable()
			.optional(),
		/** Absent on a user written before 0.10, which added the avatar slot — read as `null`. */
		avatar: z.object({ id: z.string(), updatedAt: at }).nullable().optional(),
		emailVerifiedAt: at.nullable(),
		/**
		 * The display name as a search key, already folded by the core. Absent
		 * (or `null`, once removed) on a user with no name to search, and on a
		 * user written before it existed — read as absent, so no migration is
		 * needed to read; a user is found by name once written again.
		 */
		nameKey: z.string().nullable().optional(),
		/**
		 * When the user proved their phone number, for a type with a `phone`.
		 * Absent (or `null`, once removed) on every other user, and on a user
		 * written before 0.34 — read as absent, so no migration is needed to
		 * read; `syncMongoStores` brings the validator up to date before a
		 * phone is first proved.
		 */
		phoneVerifiedAt: at.nullable().optional(),
		/**
		 * The first proof a social provider made in place of an unverified
		 * holder: no older social link is trusted. Absent on every other user —
		 * no migration is needed to read; `syncMongoStores` brings the validator
		 * up to date before such a replacement writes it, which fails
		 * `STORE_FAILED` until then.
		 */
		socialLinksSince: at.nullable().optional(),
		version: z.int().nonnegative(),
		createdAt: at,
		updatedAt: at,
	}),
	indexes: [
		/**
		 * A login is unique **per type**: a scalar `type` and a flat array of
		 * strings, so the multikey semantics are the plain ones, no collation is
		 * needed, and the driver's `keyValue` names both the type and the login
		 * that collided.
		 */
		{
			key: { type: 1, logins: 1 },
			name: 'loginUnique',
			unique: true,
			// Without it, two users holding no login at all collide: an empty
			// array is indexed as one missing value, and a unique index admits
			// one of those per type.
			partialFilterExpression: { logins: { $type: 'string' } },
		},
		/** `listUsers` reads one type in `_id` order. */
		{ key: { type: 1, _id: 1 }, name: 'typeId' },
		/**
		 * `listUsers` and `countUsers` with a `namePrefix`: an anchored range scan
		 * of the folded display name, one type at a time.
		 */
		{ key: { type: 1, nameKey: 1 }, name: 'typeNameKey' },
	],
});
