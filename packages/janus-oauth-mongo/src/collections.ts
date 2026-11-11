import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';

/**
 * The seven collections, as `@softistx/mongo` definitions.
 *
 * **What the database holds is the port's record**, with its key under `_id`:
 * the id for a client, a request and a grant, and the `sha256` hash for a
 * code and a token. `_id` is always unique, so **the unique index on each
 * secret hash is the primary key itself**. Nothing else is renamed and
 * nothing is encoded, so a record comes back byte for byte (rule 4).
 *
 * Defining them registers them with `@softistx/mongo`, so an application that
 * deploys with `syncAll(db)` creates these with the rest of its own.
 *
 * **Every TTL index is storage hygiene, not the expiry.** MongoDB's TTL
 * monitor runs about every sixty seconds, so a lapsed record stays readable
 * for up to a minute (more on a loaded server) past its time plus its grace.
 * The server compares `expiresAt` on every read, which is what expires a
 * record.
 */

const at = z.date();
const scopes = z.array(z.string());

/** Seconds a lapsed authorization code stays, so a replay is still told from an unknown code: 24 hours. */
export const CODE_GRACE_SECONDS = 24 * 60 * 60;

/** Seconds a lapsed metadata client stays before the TTL monitor drops it: 24 hours. Storage hygiene only: the server never serves a stale copy after a failed refetch. */
export const CLIENT_GRACE_SECONDS = 24 * 60 * 60;

export const oauthClients = defineCollection({
	name: 'oauthClients',
	schema: z.object({
		/** The `client_id`: an opaque id, or the HTTPS URL of a metadata document. */
		_id: z.string(),
		name: z.string(),
		redirectUris: z.array(z.string()),
		source: z.enum(['registered', 'metadata']),
		createdAt: at,
		/** `null` for a registered client, which the TTL monitor then never drops. */
		expiresAt: at.nullable(),
	}),
	indexes: [
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: CLIENT_GRACE_SECONDS,
		},
	],
});

export const oauthRequests = defineCollection({
	name: 'oauthRequests',
	schema: z.object({
		_id: z.string(),
		clientId: z.string(),
		redirectUri: z.string(),
		resource: z.string(),
		scopes,
		state: z.string().nullable(),
		codeChallenge: z.string(),
		codeChallengeMethod: z.literal('S256'),
		createdAt: at,
		expiresAt: at,
	}),
	indexes: [{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 }],
});

export const oauthCodes = defineCollection({
	name: 'oauthCodes',
	schema: z.object({
		/** `sha256(code)`. */
		_id: z.string(),
		clientId: z.string(),
		userId: z.string(),
		grantId: z.string(),
		redirectUri: z.string(),
		resource: z.string(),
		scopes,
		codeChallenge: z.string(),
		codeChallengeMethod: z.literal('S256'),
		createdAt: at,
		expiresAt: at,
		consumedAt: at.nullable(),
	}),
	indexes: [
		/** `deleteUserGrants` removes one user's codes. */
		{ key: { userId: 1 }, name: 'userId' },
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: CODE_GRACE_SECONDS,
		},
	],
});

export const oauthGrants = defineCollection({
	name: 'oauthGrants',
	schema: z.object({
		/** The UUIDv7 the server minted: `_id` order is creation order. */
		_id: z.string(),
		userId: z.string(),
		clientId: z.string(),
		resource: z.string(),
		scopes,
		createdAt: at,
		updatedAt: at,
		revokedAt: at.nullable(),
	}),
	indexes: [
		/**
		 * One grant per user x client x resource. It is what makes `upsertGrant`
		 * atomic: of concurrent upserts, the index lets one insert, and the
		 * others update it. Its prefix serves `findUserGrant`, the user's
		 * listing and the per-user revoke and delete.
		 */
		{
			key: { userId: 1, clientId: 1, resource: 1 },
			name: 'userClientResourceUnique',
			unique: true,
		},
	],
});

/** What an access token and a refresh token share. */
const tokenFields = {
	/** `sha256(token)`. */
	_id: z.string(),
	grantId: z.string(),
	userId: z.string(),
	clientId: z.string(),
	resource: z.string(),
	scopes,
	createdAt: at,
	expiresAt: at,
	revokedAt: at.nullable(),
};

export const oauthAccessTokens = defineCollection({
	name: 'oauthAccessTokens',
	schema: z.object(tokenFields),
	indexes: [
		/** `revokeGrant` sweeps a grant's tokens. */
		{ key: { grantId: 1 }, name: 'grantId' },
		/** `revokeUserGrants` and `deleteUserGrants` sweep a user's. */
		{ key: { userId: 1 }, name: 'userId' },
		{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 },
	],
});

export const oauthRefreshTokens = defineCollection({
	name: 'oauthRefreshTokens',
	schema: z.object({
		...tokenFields,
		absoluteExpiresAt: at,
		rotatedAt: at.nullable(),
	}),
	indexes: [
		{ key: { grantId: 1 }, name: 'grantId' },
		{ key: { userId: 1 }, name: 'userId' },
		/**
		 * **On the 90-day cap, not on the sliding `expiresAt`.** A token that was
		 * rotated has to stay as long as its chain can live, or a stolen copy
		 * replayed after its own expiry would answer `absent` instead of
		 * `reused`, and the grant would not be revoked. `absoluteExpiresAt` is
		 * that bound: no token of the chain outlives it.
		 */
		{
			key: { absoluteExpiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: 0,
		},
	],
});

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
		/** `findKeys` reads a partition's standing keys. */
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

/** The seven definitions, in the order `syncMongoOAuth` syncs them. */
export const oauthCollections = [
	oauthClients,
	oauthRequests,
	oauthCodes,
	oauthGrants,
	oauthAccessTokens,
	oauthRefreshTokens,
	oauthSigningKeys,
] as const;
