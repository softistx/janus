import {
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { oauthCollections } from './collections';

/**
 * Creates the seven collections, their validators and their indexes, and says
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
