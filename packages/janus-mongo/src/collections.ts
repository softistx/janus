import { defineCollection, id } from '@softistx/mongo';
import { z } from 'zod';

/**
 * The collections, as `@softistx/mongo` definitions.
 *
 * **What the database holds is the port's record**, with the id under `_id`.
 * Nothing else is renamed and nothing is encoded, so a record comes back byte
 * for byte (rule 4) and a document read in a shell reads like the record in
 * the code.
 *
 * Defining them registers them with `@softistx/mongo`, so an application that
 * deploys with `syncAll(db)` creates these (and the others of this package) with the rest of its own.
 *
 * `@softistx/mongo`'s optimistic lock and soft delete stay off. The port keeps its
 * own `version`, because it must tell `NOT_FOUND` from `VERSION_CONFLICT`,
 * which takes a second read the lock does not make; and the port has no
 * deletion to soften.
 */

/** Anything JSON. The core validated it against the application's schema already. */
const jsonObject = z.record(z.string(), z.unknown());
const at = z.date();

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
	],
});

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
export const janusCollections = [
	users,
	sessions,
	tokens,
	socialLinks,
	passkeys,
] as const;
