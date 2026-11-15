import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { oauthSigningKeys } from './signing-keys-collection';

/**
 * The eight collections, as `@softistx/mongo` definitions.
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

/**
 * What OpenID Connect adds to a record: all optional, **absent when the
 * server gave none** (never `null`), so a document written before they
 * existed is read back unchanged.
 */
const openIdFields = {
	nonce: z.string().optional(),
	authTime: at.optional(),
	amr: z.array(z.string()).optional(),
	acr: z.string().optional(),
};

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
		/** Absent for a public client (`none`). */
		tokenEndpointAuthMethod: z.enum(['none', 'client_secret_basic']).optional(),
		/** `sha256(client secret)`, hex; the secret itself is never stored. Absent for a public client. */
		secretHash: z.string().optional(),
		/** Absent means both grant types. */
		grantTypes: z
			.array(
				z.enum([
					'authorization_code',
					'refresh_token',
					'urn:ietf:params:oauth:grant-type:device_code',
				]),
			)
			.optional(),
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
		nonce: z.string().optional(),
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
		...openIdFields,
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

/** Seconds a lapsed device authorization stays, so a replayed poll is still told from an unknown device code: 24 hours. */
export const DEVICE_GRACE_SECONDS = 24 * 60 * 60;

export const oauthDeviceAuthorizations = defineCollection({
	name: 'oauthDeviceAuthorizations',
	schema: z.object({
		/** `sha256(device_code)`. */
		_id: z.string(),
		/** `sha256` of the normalised user code; unique. */
		userCodeHash: z.string(),
		clientId: z.string(),
		resource: z.string(),
		scopes,
		intervalMs: z.number(),
		lastPolledAt: at.nullable(),
		status: z.enum(['pending', 'approved', 'denied']),
		/** Set by an approval. */
		userId: z.string().optional(),
		/** Set by an approval. */
		grantId: z.string().optional(),
		createdAt: at,
		expiresAt: at,
		consumedAt: at.nullable(),
		...openIdFields,
	}),
	indexes: [
		/** The verification page looks a request up by the code the user typed, and two requests never share one. */
		{ key: { userCodeHash: 1 }, name: 'userCodeHashUnique', unique: true },
		/** `deleteUserGrants` removes one user's device authorizations. */
		{ key: { userId: 1 }, name: 'userId' },
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: DEVICE_GRACE_SECONDS,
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
		/** The one object the grant acts in; absent on a grant bound to none. */
		bound: z.object({ type: z.string(), id: z.string() }).optional(),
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
		/** `listClientGrants` and `revokeClientGrants` look a client's grants up. */
		{ key: { clientId: 1 }, name: 'clientId' },
		/**
		 * `listBoundGrants` reads one object's grants in `_id` order. Partial: a
		 * grant bound to none is not in it, so unbound grants cost the index
		 * nothing.
		 */
		{
			key: { 'bound.type': 1, 'bound.id': 1, _id: 1 },
			name: 'bound',
			partialFilterExpression: { 'bound.type': { $exists: true } },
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
	...openIdFields,
};

export const oauthAccessTokens = defineCollection({
	name: 'oauthAccessTokens',
	schema: z.object(tokenFields),
	indexes: [
		/** `revokeGrant` sweeps a grant's tokens. */
		{ key: { grantId: 1 }, name: 'grantId' },
		/** `revokeUserGrants` and `deleteUserGrants` sweep a user's. */
		{ key: { userId: 1 }, name: 'userId' },
		/** `revokeClientGrants` sweeps a client's. */
		{ key: { clientId: 1 }, name: 'clientId' },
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
		{ key: { clientId: 1 }, name: 'clientId' },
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

export { oauthSigningKeys } from './signing-keys-collection';

/** The eight definitions, in the order `syncMongoOAuth` syncs them. */
export const oauthCollections = [
	oauthClients,
	oauthRequests,
	oauthCodes,
	oauthDeviceAuthorizations,
	oauthGrants,
	oauthAccessTokens,
	oauthRefreshTokens,
	oauthSigningKeys,
] as const;
