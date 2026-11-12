import type { JanusStores, PasskeyStore } from '@softistx/janus';
import {
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { janusCollections, janusPartitionedCollections } from '../collections';
import { type PartitionOption, partitionOf } from '../partition';
import { passkeyStore } from './passkeys';
import { sessionStore } from './sessions';
import { socialLinkStore } from './social-links';
import { tokenStore } from './tokens';
import { userStore } from './users';

/**
 * `{ partition }` keeps several pools in one database (see
 * `MongoStoresOptions`); without it the storage is what it always was.
 *
 * The stores `janus()` takes — `users`, `sessions`, `tokens`, the optional `socialLinks`, and
 * `passkeys`, always present and typed so — over one MongoDB database.
 *
 * ```ts
 * const db = (await connectMongo(process.env.MONGO_URI)).db;
 * await syncMongoStores(db); // a deployment step: creates the indexes
 * const auth = janus({ user, password: { login: 'email' }, store: createMongoStores(db), hasher });
 * ```
 *
 * **Reads go through `@softistx/mongo`'s `find*`, never its `get*`.** `findById`
 * answers `undefined` for an absence, so an absence arrives as a *value*,
 * turned into `null` here, and everything that arrives as a rejection is a
 * failure. There is no path on which an absence and an outage travel the same
 * channel, so there is none on which a `catch` could confuse them.
 *
 * **Every conditional write is one driver call** on `raw`, the driver's own
 * collection: `@softistx/mongo` names no update conditioned on anything but its
 * own lock, and the port needs `version`, `revokedAt` and `kind`.
 *
 * `sessions.deleteExpiredSessions` and `tokens.deleteExpiredTokens` are not
 * implemented: a TTL index drops lapsed sessions and tokens, so
 * `auth.collectExpired()` answers `UNSUPPORTED` — which is what the port asks
 * of a store with its own expiry.
 */
export function createMongoStores(
	db: Db,
	options: MongoStoresOptions = {},
): JanusStores & { readonly passkeys: PasskeyStore } {
	const partition = partitionOf(options, 'createMongoStores');
	return {
		users: userStore(db, partition),
		sessions: sessionStore(db, partition),
		tokens: tokenStore(db, partition),
		socialLinks: socialLinkStore(db, partition),
		passkeys: passkeyStore(db, partition),
	};
}

/**
 * `createMongoStores(db, { partition })`: one user pool among several in a
 * database (one per issuer, say). Two partitions never see each other's
 * records, and a login or a credential id is unique inside its partition.
 * Opt-in and a different layout (`partitioned*` collections): run
 * `syncMongoStoresPartitioned(db)`. See `docs/guide/partitions.md`.
 */
export type MongoStoresOptions = PartitionOption;

/**
 * Creates the five collections, their validators and their indexes, and says
 * what it changed. Run it twice and the second run sends nothing.
 *
 * A deployment step, never a request-time one: it needs the `dbAdmin` role,
 * and the core never calls it (rule 6). An application that deploys with
 * `@softistx/mongo`'s `syncAll(db)` already syncs these three with its own.
 */
export function syncMongoStores(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, janusCollections, options);
}

/**
 * `syncMongoStores` for the partitioned layout (`createMongoStores(db, { partition })`):
 * the five `partitioned*` collections, with every index leading with
 * `partition`. It leaves the default collections alone, so both layouts can
 * sit in one database. A deployment step, never a request-time one.
 */
export function syncMongoStoresPartitioned(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, janusPartitionedCollections, options);
}
