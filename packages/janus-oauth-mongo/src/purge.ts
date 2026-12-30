import { getCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { oauthSigningKeys } from './collections';
import {
	oauthPartitionedAccessTokens,
	oauthPartitionedClients,
	oauthPartitionedCodes,
	oauthPartitionedDeviceAuthorizations,
	oauthPartitionedEndedSessions,
	oauthPartitionedGrants,
	oauthPartitionedRefreshTokens,
	oauthPartitionedRequests,
} from './partitioned';
import { run } from './translate';

/** The partition `createMongoSigningKeys(db)` uses when it is given none: the key set of the unpartitioned layout. */
const DEFAULT_KEYS_PARTITION = 'default';

export interface PurgeMongoOAuthPartitionOptions {
	/** The partition to empty: the name given to `createMongoOAuth` and `createMongoSigningKeys`. Required, a non-empty string. */
	readonly partition: string;
	/**
	 * Whether the partition's signing keys are deleted too. Default `true`.
	 * `false` keeps them, for a key set that outlives its store. It must be
	 * said for the partition named `default`, which is also the key set of an
	 * unpartitioned deployment (`createMongoSigningKeys(db)` with no partition).
	 */
	readonly signingKeys?: boolean;
}

/** What `purgeMongoOAuthPartition` deleted: the number of documents per collection. All zeros when the partition held nothing. */
export interface MongoOAuthPartitionPurge {
	readonly clients: number;
	readonly requests: number;
	readonly codes: number;
	readonly deviceAuthorizations: number;
	readonly grants: number;
	readonly accessTokens: number;
	readonly refreshTokens: number;
	/** The tombstones of `revokeSession`. */
	readonly endedSessions: number;
	/** `0` when `signingKeys` is `false`. */
	readonly signingKeys: number;
}

/**
 * What a purge empties, in the order it does: the secrets first (tokens,
 * codes, requests), then the grants and the clients, then the tombstones of
 * ended sessions (they must outlast what they refuse), and the signing keys
 * last, so a purge that stops half-way leaves nothing a client can still
 * spend. `partitions.purge.spec.ts` holds this list equal to
 * `oauthPartitionedCollections`: a collection added to the layout and not
 * here fails it.
 */
export const PURGED = [
	['accessTokens', oauthPartitionedAccessTokens],
	['refreshTokens', oauthPartitionedRefreshTokens],
	['codes', oauthPartitionedCodes],
	['deviceAuthorizations', oauthPartitionedDeviceAuthorizations],
	['requests', oauthPartitionedRequests],
	['grants', oauthPartitionedGrants],
	['clients', oauthPartitionedClients],
	['endedSessions', oauthPartitionedEndedSessions],
	['signingKeys', oauthSigningKeys],
] as const;

function optionsOf(options: PurgeMongoOAuthPartitionOptions): {
	partition: string;
	signingKeys: boolean;
} {
	const where = 'purgeMongoOAuthPartition';
	if (typeof options !== 'object' || options === null) {
		throw new TypeError(`${where}: pass { partition }`);
	}
	const { partition, signingKeys } = options;
	if (typeof partition !== 'string' || partition === '') {
		throw new TypeError(`${where}: partition must be a non-empty string`);
	}
	if (signingKeys !== undefined && typeof signingKeys !== 'boolean') {
		throw new TypeError(`${where}: signingKeys is a boolean`);
	}
	if (partition === DEFAULT_KEYS_PARTITION && signingKeys === undefined) {
		throw new TypeError(
			`${where}: the signing keys of the partition 'default' are also those of an unpartitioned deployment; say signingKeys: true to delete them or false to keep them`,
		);
	}
	return { partition, signingKeys: signingKeys ?? true };
}

/**
 * **Destructive, and not undoable**: deletes every document of one partition
 * in the eight partitioned OAuth collections (clients, authorization requests,
 * codes, device authorizations, grants, access tokens, refresh tokens, ended
 * sessions) and the partition's signing keys. For the day an issuer is deleted
 * for good.
 *
 * ```ts
 * const deleted = await purgeMongoOAuthPartition(db, { partition: 'issuer-a' });
 * // { clients: 2, requests: 0, codes: 1, deviceAuthorizations: 0, grants: 5, accessTokens: 9, refreshTokens: 5, endedSessions: 0, signingKeys: 2 }
 * ```
 *
 * - It never touches the default (unpartitioned) collections, nor another
 *   partition: every delete is filtered on the exact `partition`.
 * - It is idempotent: a second run, or a partition that never existed,
 *   answers zeros.
 * - A missing, empty or non-string `partition` is a `TypeError`, before any
 *   I/O. There is no "purge everything".
 * - It is not a transaction: the collections are emptied one after the
 *   other. A failure is a `StoreFailure`; run it again to finish.
 * - Stop serving the issuer first: a request still in flight can write a
 *   record after its collection was emptied. A second run removes it.
 * - Once the signing keys are gone, no JWT access token of the partition
 *   verifies any more, and the keys cannot be recovered.
 */
export async function purgeMongoOAuthPartition(
	db: Db,
	options: PurgeMongoOAuthPartitionOptions,
): Promise<MongoOAuthPartitionPurge> {
	if (typeof db?.collection !== 'function') {
		throw new TypeError(
			`purgeMongoOAuthPartition: pass the Db your app opened with @softistx/mongo (got ${db === null ? 'null' : typeof db})`,
		);
	}
	const { partition, signingKeys } = optionsOf(options);
	const deleted: Record<(typeof PURGED)[number][0], number> = {
		clients: 0,
		requests: 0,
		codes: 0,
		deviceAuthorizations: 0,
		grants: 0,
		accessTokens: 0,
		refreshTokens: 0,
		endedSessions: 0,
		signingKeys: 0,
	};
	await run('purgePartition', async () => {
		for (const [key, definition] of PURGED) {
			if (key === 'signingKeys' && !signingKeys) continue;
			const { deletedCount } = await getCollection(
				db,
				definition,
			).raw.deleteMany({ partition });
			deleted[key] = deletedCount;
		}
	});
	return deleted;
}
