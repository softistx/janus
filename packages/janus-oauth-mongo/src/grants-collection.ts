import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at, authorizationDetails, scopes } from './collection-fields';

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
		authorizationDetails,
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
