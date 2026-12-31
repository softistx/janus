import type { OAuthStore } from '@softistx/janus-oauth';
import type { Db } from 'mongodb';
import { chainStore } from './chain';
import { clientStore } from './clients';
import { codeStore } from './codes';
import type { StoreContext } from './context';
import { deviceStore } from './device';
import { grantStore } from './grants';
import { openCollections } from './open';
import { requestStore } from './requests';
import { rotateStore } from './rotate';
import { sessionStore } from './sessions';
import { tokenStore } from './tokens';

export interface MongoOAuthOptions {
	/** Keeps several stores in one database (one per issuer, say). Default: none, the unpartitioned layout. Two partitions never see each other's records. */
	readonly partition?: string;
}

/**
 * The `OAuthStore` of `@softistx/janus-oauth`, over one MongoDB database.
 *
 * `{ partition }` keeps several stores in one database, one per issuer (see
 * `createOAuthIssuers`): the same store over the partitioned collections,
 * where every key and every index is scoped by the partition, so a client, a
 * code, a token or a grant of one partition does not exist in another. It is
 * opt-in and a different layout: run `syncMongoOAuthPartitioned(db)`, and
 * `docs/guide/partitions.md` has the migration. Without it the storage is
 * what it always was.
 *
 * ```ts
 * await syncMongoOAuth(db); // a deployment step: creates the indexes
 * const store = createMongoOAuth(db); // an OAuthStore
 * const oauth = createOAuthServer({ auth, store, issuer, resources });
 * ```
 *
 * **Every conditional write is one driver call** on a single document, so
 * the database decides who wins:
 *
 * - `consumeOAuthCode` is one `findOneAndUpdate` filtered on
 *   `consumedAt: null` and `expiresAt > now`; the loser reads the document
 *   to tell `replayed` from `absent`;
 * - `consumeAuthorizationRequest` is one `findOneAndDelete`;
 * - `decideDeviceAuthorization` and every step of `pollDeviceAuthorization`
 *   (approved once, pending, `slow_down`) are one `findOneAndUpdate` on the
 *   device code's document, with the server's `now`;
 * - `upsertGrant` is one upsert on the unique `(userId, clientId, resource)`
 *   index, and `$setOnInsert` is what keeps an existing grant's `id` and
 *   `createdAt`;
 * - `revokeGrant` keeps a first `revokedAt` with a pipeline update and
 *   **always sweeps the grant's tokens that are still standing**, so a second
 *   call closes the window a racing rotation left.
 *
 * **`rotateRefreshToken` is the one method that writes several documents**,
 * and the port asks it to be all or nothing, so it runs in a transaction:
 * MongoDB must be a replica set or a sharded cluster, as it must be for
 * `@softistx/janus-mongo`'s relation store. A standalone `mongod` rejects it with
 * a `StoreFailure`.
 *
 * The eight collections are opened with `readPreference: 'primary'`: the server
 * re-reads a grant after storing tokens and must see the latest revoke.
 *
 * Reads reach for the driver's `findOne` and answer a lapsed or revoked
 * record as it is stored; an absence is `null`, and everything that rejects is
 * a `StoreFailure`.
 *
 * `deleteExpiredOAuthRecords` is not implemented: TTL indexes drop lapsed
 * records, which is what the port asks of a store with its own expiry.
 */
export function createMongoOAuth(
	db: Db,
	options: MongoOAuthOptions = {},
): OAuthStore {
	if (typeof db?.collection !== 'function') {
		throw new TypeError(
			`createMongoOAuth: pass the Db your app opened with @softistx/mongo (got ${db === null ? 'null' : typeof db})`,
		);
	}
	if (typeof options !== 'object' || options === null) {
		throw new TypeError('createMongoOAuth: options must be an object');
	}
	// Omitting the key keeps the default layout; a key that is present must be a name.
	const partition: string | null =
		'partition' in options ? (options.partition as string) : null;
	if (
		'partition' in options &&
		(typeof partition !== 'string' || partition === '')
	) {
		throw new TypeError(
			'createMongoOAuth: partition must be a non-empty string',
		);
	}
	const context: StoreContext = {
		collections: openCollections(db, partition !== null),
		partition,
	};

	return {
		...clientStore(context),
		...requestStore(context),
		...codeStore(context),
		...deviceStore(context),
		...grantStore(context),
		...tokenStore(context),
		...rotateStore(context, db),
		...chainStore(context),
		...sessionStore(context),
	};
}
