import type { OAuthStore } from '@softistx/janus-oauth';
import { getCollection } from '@softistx/mongo';
import type { Collection, Db, Document } from 'mongodb';
import {
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
} from '../collections';
import { clientStore } from './clients';
import { codeStore } from './codes';
import type { OAuthCollections, StoreContext } from './context';
import { grantStore } from './grants';
import { requestStore } from './requests';
import { rotateStore } from './rotate';
import { tokenStore } from './tokens';

/** A collection opened on the primary, so a read sees the latest acknowledged write. */
function primary<T extends Document>(
	db: Db,
	raw: Collection<T>,
): Collection<T> {
	return db.collection<T>(raw.collectionName, { readPreference: 'primary' });
}

/**
 * The `OAuthStore` of `@softistx/janus-oauth`, over one MongoDB database.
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
 * The six collections are opened with `readPreference: 'primary'`: the server
 * re-reads a grant after storing tokens and must see the latest revoke.
 *
 * Reads reach for the driver's `findOne` and answer a lapsed or revoked
 * record as it is stored; an absence is `null`, and everything that rejects is
 * a `StoreFailure`.
 *
 * `deleteExpiredOAuthRecords` is not implemented: TTL indexes drop lapsed
 * records, which is what the port asks of a store with its own expiry.
 */
export function createMongoOAuth(db: Db): OAuthStore {
	if (db === undefined || db === null) {
		throw new TypeError(
			`createMongoOAuth: pass the Db your app opened with @softistx/mongo (got ${db})`,
		);
	}
	const collections: OAuthCollections = {
		clients: primary(db, getCollection(db, oauthClients).raw),
		requests: primary(db, getCollection(db, oauthRequests).raw),
		codes: primary(db, getCollection(db, oauthCodes).raw),
		grants: primary(db, getCollection(db, oauthGrants).raw),
		access: primary(db, getCollection(db, oauthAccessTokens).raw),
		refresh: primary(db, getCollection(db, oauthRefreshTokens).raw),
	};
	const context: StoreContext = { collections };

	return {
		...clientStore(context),
		...requestStore(context),
		...codeStore(context),
		...grantStore(context),
		...tokenStore(context),
		...rotateStore(context, db),
	};
}
