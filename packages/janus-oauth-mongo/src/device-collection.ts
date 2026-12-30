import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { authorizationDetails } from './collection-fields';

const at = z.date();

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
		scopes: z.array(z.string()),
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
		authorizationDetails,
		nonce: z.string().optional(),
		authTime: at.optional(),
		amr: z.array(z.string()).optional(),
		acr: z.string().optional(),
		sid: z.string().optional(),
	}),
	indexes: [
		/** The verification page looks a request up by the code the user typed, and two requests never share one. */
		{ key: { userCodeHash: 1 }, name: 'userCodeHashUnique', unique: true },
		/** `deleteUserGrants` removes one user's device authorizations. */
		{ key: { userId: 1 }, name: 'userId' },
		/** `revokeGrant` spends the approvals of one grant; only approved records carry a `grantId`. */
		{ key: { grantId: 1 }, name: 'grantId', sparse: true },
		/** `revokeClientGrants` spends the approvals of one client. */
		{ key: { clientId: 1 }, name: 'clientId' },
		/** `revokeSession` spends the approvals of one session; partial: only an approval made from a session has one. */
		{
			key: { sid: 1 },
			name: 'sid',
			partialFilterExpression: { sid: { $exists: true } },
		},
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: DEVICE_GRACE_SECONDS,
		},
	],
});
