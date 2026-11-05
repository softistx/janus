import type { ApiKeyRecord, ApiKeyStore, Id } from '@softistx/janus';
import {
	type DocumentOf,
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { apiKeys } from '../collections';
import { run, settle, unexpectedDuplicate } from '../translate';

type ApiKeyDocument = DocumentOf<typeof apiKeys>;

function toDocument(record: ApiKeyRecord): ApiKeyDocument {
	return {
		_id: record.id,
		userId: record.userId,
		name: record.name,
		secretHash: record.secretHash,
		createdAt: record.createdAt,
		expiresAt: record.expiresAt,
		lastUsedAt: record.lastUsedAt,
		revokedAt: record.revokedAt,
	};
}

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
function toRecord(document: ApiKeyDocument): ApiKeyRecord {
	return {
		id: document._id,
		userId: document.userId as Id,
		name: document.name,
		secretHash: document.secretHash,
		createdAt: document.createdAt,
		expiresAt: document.expiresAt,
		lastUsedAt: document.lastUsedAt,
		revokedAt: document.revokedAt,
	};
}

/** One page of a user's keys in id order, whatever their state. */
async function listPage(
	db: Db,
	userId: string,
	first: number,
	after: string | null,
): Promise<{ items: ApiKeyRecord[]; nextCursor: Id | null }> {
	// One more than the page, to know whether another follows.
	const found = await getCollection(db, apiKeys).findMany({
		filter: after === null ? { userId } : { userId, _id: { $gt: after } },
		sort: { _id: 1 },
		limit: first + 1,
	});
	const items = found.slice(0, first).map(toRecord);
	const last = items.at(-1);

	return {
		items,
		nextCursor: found.length > first && last !== undefined ? last.id : null,
	};
}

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
 * keeping the first `revokedAt`.
 *
 * `deleteExpiredApiKeys` is not implemented: a TTL index drops lapsed keys
 * (after a grace), so `auth.collectExpired()` has nothing to do for them.
 */
export function createMongoApiKeys(db: Db): ApiKeyStore {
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
			run$('listUserApiKeys', () => listPage(db, userId, first, after)),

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
