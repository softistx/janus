import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import {
	at,
	authorizationDetails,
	openIdFields,
	scopes,
} from './collection-fields';

/** Seconds a lapsed authorization code stays, so a replay is still told from an unknown code: 24 hours. */
export const CODE_GRACE_SECONDS = 24 * 60 * 60;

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
		dpopJkt: z.string().optional(),
		authorizationDetails,
		acrValues: z.array(z.string()).optional(),
		maxAge: z.number().int().nonnegative().optional(),
		prompt: z.array(z.string()).optional(),
		loginHint: z.string().optional(),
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
		dpopJkt: z.string().optional(),
		authorizationDetails,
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
