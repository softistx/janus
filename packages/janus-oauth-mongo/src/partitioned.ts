import { defineCollection } from '@softistx/mongo';
import type { IndexDescription } from 'mongodb';
import { z } from 'zod';
import {
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthDeviceAuthorizations,
	oauthEndedSessions,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
	oauthSigningKeys,
} from './collections';

/**
 * The partitioned layout, for `createMongoOAuth(db, { partition })`: the same
 * eight collections under other names, so the default layout is untouched.
 *
 * Each document carries its `partition` and its `_id` is
 * `JSON.stringify([partition, id])`, the form the signing keys already use,
 * so no two partitions share a key (a client id, a secret hash, a grant id).
 * Every index that is not a TTL index starts with `partition`, and a unique
 * one is unique inside a partition: two issuers can hold a grant for the
 * same user, client and resource. A TTL index stays on its own field, since
 * MongoDB only expires on a single-field index.
 *
 * They are derived from the default definitions, so a field or an index
 * added there reaches both layouts.
 */

function partitionIndex(index: IndexDescription): IndexDescription {
	if (index.expireAfterSeconds !== undefined) return index;
	return { ...index, key: { partition: 1, ...index.key } };
}

function partitioned(
	definition: {
		readonly schema: z.ZodObject;
		readonly indexes: readonly IndexDescription[];
	},
	name: string,
) {
	return defineCollection({
		name,
		schema: definition.schema.extend({ partition: z.string() }),
		// The cast: `defineCollection` types index keys on this schema's literal shape, which a derived definition cannot name; the keys are the base ones plus `partition`.
		indexes: definition.indexes.map(partitionIndex) as never,
	});
}

export const oauthPartitionedClients = partitioned(
	oauthClients,
	'oauthPartitionedClients',
);
export const oauthPartitionedRequests = partitioned(
	oauthRequests,
	'oauthPartitionedRequests',
);
export const oauthPartitionedCodes = partitioned(
	oauthCodes,
	'oauthPartitionedCodes',
);
export const oauthPartitionedDeviceAuthorizations = partitioned(
	oauthDeviceAuthorizations,
	'oauthPartitionedDeviceAuthorizations',
);
export const oauthPartitionedGrants = partitioned(
	oauthGrants,
	'oauthPartitionedGrants',
);
export const oauthPartitionedAccessTokens = partitioned(
	oauthAccessTokens,
	'oauthPartitionedAccessTokens',
);
export const oauthPartitionedRefreshTokens = partitioned(
	oauthRefreshTokens,
	'oauthPartitionedRefreshTokens',
);
export const oauthPartitionedEndedSessions = partitioned(
	oauthEndedSessions,
	'oauthPartitionedEndedSessions',
);

/** The partitioned layout's definitions, in the order `syncMongoOAuthPartitioned` syncs them; the signing keys are the default layout's, already partitioned. */
export const oauthPartitionedCollections = [
	oauthPartitionedClients,
	oauthPartitionedRequests,
	oauthPartitionedCodes,
	oauthPartitionedDeviceAuthorizations,
	oauthPartitionedGrants,
	oauthPartitionedAccessTokens,
	oauthPartitionedRefreshTokens,
	oauthPartitionedEndedSessions,
	oauthSigningKeys,
] as const;
