import type { PgDatabase } from '@softistx/drizzle/pg';
import type { ApiKeyRecord, CursorPage, Id } from '@softistx/janus';
import { and, asc, gt, type SQL } from 'drizzle-orm';
import type { JanusTables } from '../tables';

export type ApiKeysTable = JanusTables['apiKeys'];
export type Row = ApiKeysTable['$inferSelect'];

/** What every method needs: the database and the API keys table. */
export interface ApiKeysContext {
	readonly db: PgDatabase;
	readonly table: ApiKeysTable;
}

export function toRow(record: ApiKeyRecord): Row {
	return {
		id: record.id,
		userId: record.userId,
		name: record.name,
		secretHash: record.secretHash,
		createdAt: record.createdAt,
		expiresAt: record.expiresAt,
		lastUsedAt: record.lastUsedAt,
		revokedAt: record.revokedAt,
		scopes: record.scopes === undefined ? null : [...record.scopes],
		boundType: record.bound?.type ?? null,
		boundId: record.bound?.id ?? null,
		details:
			record.details === undefined ? null : structuredClone(record.details),
		expiryNotifiedAt: record.expiryNotifiedAt ?? null,
		replacedBy: record.replacedBy ?? null,
	};
}

// Rebuilt field by field: a null column is an absent field, as in the other
// adapters, so a key stored without scopes is answered without them.
export function toRecord(row: Row): ApiKeyRecord {
	return {
		id: row.id,
		userId: row.userId as Id | null,
		name: row.name,
		secretHash: row.secretHash,
		createdAt: row.createdAt,
		expiresAt: row.expiresAt,
		lastUsedAt: row.lastUsedAt,
		revokedAt: row.revokedAt,
		...(row.scopes === null ? {} : { scopes: row.scopes }),
		...(row.boundType === null || row.boundId === null
			? {}
			: { bound: { type: row.boundType, id: row.boundId } }),
		...(row.details === null ? {} : { details: row.details }),
		...(row.expiryNotifiedAt === null
			? {}
			: { expiryNotifiedAt: row.expiryNotifiedAt }),
		...(row.replacedBy === null ? {} : { replacedBy: row.replacedBy }),
	};
}

/** One page of the keys that match `where`, in id order, whatever their state. */
export async function listPage(
	{ db, table }: ApiKeysContext,
	where: SQL | undefined,
	first: number,
	after: string | null,
): Promise<CursorPage<ApiKeyRecord>> {
	// One more than the page, to know whether another follows.
	const rows = await db
		.select()
		.from(table)
		.where(and(where, after === null ? undefined : gt(table.id, after)))
		.orderBy(asc(table.id))
		.limit(first + 1);
	const items = rows.slice(0, first).map(toRecord);
	const last = items.at(-1);
	return {
		items,
		nextCursor: rows.length > first && last !== undefined ? last.id : null,
	};
}
