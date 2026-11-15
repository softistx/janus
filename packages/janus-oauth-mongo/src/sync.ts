import {
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { oauthCollections } from './collections';
import { oauthDpopReplay } from './dpop-replay-collection';
import { oauthPartitionedCollections } from './partitioned';

/**
 * Creates the nine collections, their validators and their indexes, and says
 * what it changed. Run it twice and the second run sends nothing.
 *
 * A deployment step, never a request-time one: it needs the `dbAdmin` role.
 * An application that deploys with `@softistx/mongo`'s `syncAll(db)` already
 * syncs them with its own.
 */
export function syncMongoOAuth(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, oauthCollections, options);
}

/**
 * `syncMongoOAuth` for the partitioned layout (`createMongoOAuth(db, { partition })`):
 * the seven partitioned collections, the signing keys (whose collection is
 * partitioned already) and `oauthDpopReplay` (its keys carry no partition). It leaves the default collections alone, so both
 * layouts can sit in one database while a deployment moves from one to the
 * other (`docs/guide/partitions.md`).
 */
export function syncMongoOAuthPartitioned(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(
		db,
		[...oauthPartitionedCollections, oauthDpopReplay],
		options,
	);
}
