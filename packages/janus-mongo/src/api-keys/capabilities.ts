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
 * conditions (not revoked, not replaced), so of concurrent calls setting
 * `replacedBy` exactly one matches. `details: null` is `$unset`; `expiresAt:
 * null` is stored as `null`, which the TTL index skips.
 */
export function updateMethods(db: Db, run$: Run): ApiKeyUpdateMethods {
	const collection = getCollection(db, apiKeys);

	return {
		updateApiKey: (id, patch) =>
			run$('updateApiKey', async () => {
				const set = {
					...(patch.name === undefined ? {} : { name: patch.name }),
					...(patch.scopes === undefined ? {} : { scopes: [...patch.scopes] }),
					...(patch.details === undefined || patch.details === null
						? {}
						: { details: structuredClone(patch.details) }),
					...(patch.expiresAt === undefined
						? {}
						: { expiresAt: patch.expiresAt }),
					...(patch.replacedBy === undefined
						? {}
						: { replacedBy: patch.replacedBy }),
				};
				const unset = patch.details === null ? { details: '' as const } : {};
				const update = {
					...(Object.keys(set).length === 0 ? {} : { $set: set }),
					...(patch.details === null ? { $unset: unset } : {}),
				};
				const filter = {
					_id: id,
					revokedAt: null,
					replacedBy: { $exists: false },
				};

				// An empty patch writes nothing: answer the key as it stands.
				if (Object.keys(update).length === 0) {
					const found = await collection.raw.findOne(filter);
					return found === null ? null : toRecord(found);
				}

				const written = await collection.raw.findOneAndUpdate(filter, update, {
					returnDocument: 'after',
				});
				return written === null ? null : toRecord(written);
			}),
	};
}
