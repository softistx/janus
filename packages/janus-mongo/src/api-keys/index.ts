import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '@softistx/janus';
import {
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { apiKeys } from '../collections';
import { run, settle, unexpectedDuplicate } from '../translate';
import {
	boundMethods,
	expiryNoticeMethods,
	updateMethods,
	userBoundMethods,
} from './capabilities';
import { listPage, toDocument, toRecord } from './records';

/**
 * The `ApiKeyStore` of `@softistx/janus`' opt-in API key port, over one MongoDB
 * database.
 *
 * ```ts
 * await syncMongoApiKeys(db); // a deployment step: creates the indexes
 * const store = createMongoApiKeys(db); // an ApiKeyStore
 * ```
 *
 * Every conditional write is one driver call: `touchApiKey` is one
 * `updateOne` whose filter holds the staleness test, so of concurrent calls
 * on a stale key exactly one matches. `revokeApiKey` is a pipeline update,
 * keeping the first `revokedAt`. `markApiKeyExpiryNotified` is one
 * `updateOne` whose filter holds `expiryNotifiedAt: null`, so of concurrent
 * calls exactly one writes.
 *
 * `updateApiKey` is one `findOneAndUpdate` whose filter holds the standing
 * test and `replacedBy` absent, for every patch: of concurrent rotations
 * exactly one writes, and a replaced key takes no edit.
 *
 * It has every optional capability, `bound`, `userBound`, `expiryNotice` and `update`: `scopes` and
 * `bound` are stored as given, and absent on a key created without them.
 *
 * `deleteExpiredApiKeys` is not implemented: a TTL index drops lapsed keys
 * (after a grace), so `auth.collectExpired()` has nothing to do for them.
 */
export function createMongoApiKeys(
	db: Db,
): ApiKeyStore &
	ApiKeyBoundMethods &
	ApiKeyUserBoundMethods &
	ApiKeyExpiryNoticeMethods &
	ApiKeyUpdateMethods {
	const collection = getCollection(db, apiKeys);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('apiKeys', operation, body);

	return {
		insertApiKey: (record) =>
			run$('insertApiKey', async () => {
				const outcome = await settle(
					collection.raw.insertOne(toDocument(record)),
				);
				if (!('duplicate' in outcome)) return;

				// Idempotent under retry: a key with this id is already there.
				if ((await collection.findById(record.id)) !== undefined) return;
				throw unexpectedDuplicate('apiKeys', 'insertApiKey', outcome.duplicate);
			}),

		findApiKey: (id) =>
			run$('findApiKey', async () => {
				const found = await collection.findById(id);
				return found === undefined ? null : toRecord(found);
			}),

		listUserApiKeys: (userId, { first, after }) =>
			run$('listUserApiKeys', () => listPage(db, { userId }, first, after)),

		touchApiKey: (id, at, staleBefore) =>
			run$('touchApiKey', async () => {
				const result = await collection.raw.updateOne(
					{
						_id: id,
						revokedAt: null,
						$or: [{ lastUsedAt: null }, { lastUsedAt: { $lt: staleBefore } }],
					},
					{ $set: { lastUsedAt: at } },
				);
				return result.matchedCount === 1;
			}),

		revokeApiKey: (id, at) =>
			run$('revokeApiKey', async () => {
				// A pipeline, so a key already revoked keeps its first
				// `revokedAt` and still counts as matched.
				const result = await collection.raw.updateOne({ _id: id }, [
					{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
				]);
				return result.matchedCount === 1;
			}),

		revokeUserApiKeys: (userId, at) =>
			run$('revokeUserApiKeys', async () => {
				const result = await collection.raw.updateMany(
					{ userId, revokedAt: null },
					{ $set: { revokedAt: at } },
				);
				return result.modifiedCount;
			}),

		deleteUserApiKeys: (userId) =>
			run$('deleteUserApiKeys', async () => {
				const result = await collection.raw.deleteMany({ userId });
				return result.deletedCount;
			}),
		...boundMethods(db, run$),
		...userBoundMethods(db, run$),
		...expiryNoticeMethods(db, run$),
		...updateMethods(db, run$),
	};
}

/**
 * Creates the `apiKeys` collection, its validator and its indexes, and says
 * what it changed. A deployment step, as `syncMongoStores` is — and a separate
 * one, because API keys are opt-in.
 */
export function syncMongoApiKeys(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, [apiKeys], options);
}
