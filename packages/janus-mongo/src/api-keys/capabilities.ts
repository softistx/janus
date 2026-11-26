import type {
	ApiKeyBound,
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '@softistx/janus';
import { getCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { apiKeys } from '../collections';
import { listPage, toRecord } from './records';

/** How the store runs one method: its `StoreFailure` translation. */
type Run = <T>(operation: string, body: () => Promise<T>) => Promise<T>;

/** The filter of the keys bound to one object. */
function boundTo(bound: ApiKeyBound) {
	return { 'bound.type': bound.type, 'bound.id': bound.id };
}

/** The `bound` capability: an object's keys through the partial `bound` index. */
export function boundMethods(db: Db, run$: Run): ApiKeyBoundMethods {
	const collection = getCollection(db, apiKeys);

	return {
		listBoundApiKeys: (bound, { first, after }) =>
			run$('listBoundApiKeys', () =>
				listPage(db, boundTo(bound), first, after),
			),

		revokeBoundApiKeys: (userId, bound, at) =>
			run$('revokeBoundApiKeys', async () => {
				const result = await collection.raw.updateMany(
					{ ...boundTo(bound), userId, revokedAt: null },
					{ $set: { revokedAt: at } },
				);
				return result.modifiedCount;
			}),
	};
}

/**
 * The `userBound` capability: one user's keys of one object, or the unbound
 * ones (a key whose `bound` is absent), through the
 * `userId` index.
 */
export function userBoundMethods(db: Db, run$: Run): ApiKeyUserBoundMethods {
	return {
		listUserBoundApiKeys: (userId, bound, { first, after }) =>
			run$('listUserBoundApiKeys', () =>
				listPage(
					db,
					bound === null
						? { userId, bound: { $exists: false } }
						: { userId, ...boundTo(bound) },
					first,
					after,
				),
			),
	};
}

/** The `expiryNotice` capability: `expiryNotifiedAt` is absent until set, never null. */
export function expiryNoticeMethods(
	db: Db,
	run$: Run,
): ApiKeyExpiryNoticeMethods {
	const collection = getCollection(db, apiKeys);

	return {
		listExpiringApiKeys: ({ now, before, first, after }) =>
			run$('listExpiringApiKeys', () =>
				listPage(
					db,
					{
						revokedAt: null,
						// Absent until notified; never stored as null.
						expiryNotifiedAt: { $exists: false },
						expiresAt: { $gt: now, $lte: before },
					},
					first,
					after,
				),
			),

		markApiKeyExpiryNotified: (id, at) =>
			run$('markApiKeyExpiryNotified', async () => {
				const result = await collection.raw.updateOne(
					{ _id: id, expiryNotifiedAt: { $exists: false } },
					{ $set: { expiryNotifiedAt: at } },
				);
				return result.matchedCount === 1;
			}),
	};
}

/**
 * The `update` capability: one `findOneAndUpdate` whose filter holds the
 * standing test (`revokedAt: null`) and, when the patch replaces the key,
 * `replacedBy` absent — so of concurrent rotations exactly one matches, and
 * a refused patch writes nothing. `replacedBy` is absent until set.
 */
export function updateMethods(db: Db, run$: Run): ApiKeyUpdateMethods {
	const collection = getCollection(db, apiKeys);

	return {
		updateApiKey: (id, patch) =>
			run$('updateApiKey', async () => {
				const set = {
					...(patch.name === undefined ? {} : { name: patch.name }),
					...(patch.scopes === undefined ? {} : { scopes: [...patch.scopes] }),
					...(patch.details === undefined
						? {}
						: { details: structuredClone(patch.details) }),
					...(patch.expiresAt === undefined
						? {}
						: { expiresAt: patch.expiresAt }),
					...(patch.replacedBy === undefined
						? {}
						: { replacedBy: patch.replacedBy }),
					...(patch.expiryNotifiedAt === undefined
						? {}
						: { expiryNotifiedAt: patch.expiryNotifiedAt }),
				};
				const filter = {
					_id: id,
					revokedAt: null,
					// Replaced once, and an edit cannot land on a replaced key.
					replacedBy: { $exists: false },
				};
				if (Object.keys(set).length === 0) {
					const found = await collection.raw.findOne(filter);
					return found === null ? null : toRecord(found);
				}
				const updated = await collection.raw.findOneAndUpdate(
					filter,
					{ $set: set },
					{ returnDocument: 'after' },
				);
				return updated === null ? null : toRecord(updated);
			}),
	};
}
