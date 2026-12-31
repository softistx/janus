import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import {
	at,
	authorizationDetails,
	openIdFields,
	scopes,
} from './collection-fields';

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
	/** The DPoP key thumbprint; absent when not bound. */
	jkt: z.string().optional(),
	/** The sign-in the token was born of; absent on a token older than chains. */
	chainId: z.string().optional(),
	authorizationDetails,
	...openIdFields,
};

export const oauthAccessTokens = defineCollection({
	name: 'oauthAccessTokens',
	schema: z.object({
		...tokenFields,
		/** The actor of a delegated token (RFC 8693); absent when not delegated. */
		actor: z
			.object({ sub: z.string(), clientId: z.string().optional() })
			.optional(),
	}),
	indexes: [
		/** `revokeGrant` sweeps a grant's tokens. */
		{ key: { grantId: 1 }, name: 'grantId' },
		/** `revokeUserGrants` and `deleteUserGrants` sweep a user's. */
		{ key: { userId: 1 }, name: 'userId' },
		/** `revokeClientGrants` sweeps a client's. */
		{ key: { clientId: 1 }, name: 'clientId' },
		/** `listGrantsBySid` reads the tokens of one session; partial: a token issued under no session costs the index nothing. */
		{
			key: { sid: 1 },
			name: 'sid',
			partialFilterExpression: { sid: { $exists: true } },
		},
		{ key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 },
	],
});

export const oauthRefreshTokens = defineCollection({
	name: 'oauthRefreshTokens',
	schema: z.object({
		...tokenFields,
		absoluteExpiresAt: at,
		rotatedAt: at.nullable(),
		/**
		 * How many uses of this spent token `claimRefreshReuse` has counted;
		 * absent until the first. Not part of the record.
		 */
		toleratedUses: z.number().int().optional(),
	}),
	indexes: [
		{ key: { grantId: 1 }, name: 'grantId' },
		{ key: { userId: 1 }, name: 'userId' },
		{ key: { clientId: 1 }, name: 'clientId' },
		/** `listGrantsBySid` reads the tokens of one session; partial: a token issued under no session costs the index nothing. */
		{
			key: { sid: 1 },
			name: 'sid',
			partialFilterExpression: { sid: { $exists: true } },
		},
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
