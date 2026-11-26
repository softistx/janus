import type { ApiKeyRecord, CursorPage, Id } from '@softistx/janus';
import { type DocumentOf, type FilterOf, getCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { apiKeys } from '../collections';

type ApiKeyDocument = DocumentOf<typeof apiKeys>;

export function toDocument(record: ApiKeyRecord): ApiKeyDocument {
	return {
		_id: record.id,
		userId: record.userId,
		name: record.name,
		secretHash: record.secretHash,
		createdAt: record.createdAt,
		expiresAt: record.expiresAt,
		lastUsedAt: record.lastUsedAt,
		revokedAt: record.revokedAt,
		// Absent when unset, so a key without them is stored as before.
		...(record.scopes === undefined ? {} : { scopes: [...record.scopes] }),
		...(record.bound === undefined
			? {}
			: { bound: { type: record.bound.type, id: record.bound.id } }),
		...(record.details === undefined
			? {}
			: { details: structuredClone(record.details) }),
		...(record.expiryNotifiedAt === undefined
			? {}
			: { expiryNotifiedAt: record.expiryNotifiedAt }),
		...(record.replacedBy === undefined
			? {}
			: { replacedBy: record.replacedBy }),
	};
}

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
export function toRecord(document: ApiKeyDocument): ApiKeyRecord {
	return {
		id: document._id,
		userId: document.userId as Id | null,
		name: document.name,
		secretHash: document.secretHash,
		createdAt: document.createdAt,
		expiresAt: document.expiresAt,
		lastUsedAt: document.lastUsedAt,
		revokedAt: document.revokedAt,
		...(document.scopes === undefined ? {} : { scopes: document.scopes }),
		...(document.bound === undefined
			? {}
			: { bound: { type: document.bound.type, id: document.bound.id } }),
		...(document.details === undefined ? {} : { details: document.details }),
		...(document.expiryNotifiedAt === undefined
			? {}
			: { expiryNotifiedAt: document.expiryNotifiedAt }),
		...(document.replacedBy === undefined
			? {}
			: { replacedBy: document.replacedBy }),
	};
}

/** One page of the keys that match `filter`, in id order, whatever their state. */
export async function listPage(
	db: Db,
	filter: FilterOf<typeof apiKeys>,
	first: number,
	after: string | null,
): Promise<CursorPage<ApiKeyRecord>> {
	// One more than the page, to know whether another follows.
	const found = await getCollection(db, apiKeys).findMany({
		filter: after === null ? filter : { ...filter, _id: { $gt: after } },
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
