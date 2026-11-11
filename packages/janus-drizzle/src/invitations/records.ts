import { DataError, toDataError } from '@softistx/drizzle';
import type { PgDatabase } from '@softistx/drizzle/pg';
import type { Id, InvitationPatch, InvitationRecord } from '@softistx/janus';
import { eq } from 'drizzle-orm';
import type { JanusTables } from '../tables';

export type InvitationsTable = JanusTables['invitations'];
export type Row = InvitationsTable['$inferSelect'];

/** What every method needs: the database and the invitations table. */
export interface InvitationsContext {
	readonly db: PgDatabase;
	readonly table: InvitationsTable;
}

// Rebuilt field by field: the row's user ids are plain strings here.
export function toRecord(row: Row): InvitationRecord {
	return {
		id: row.id,
		scope: row.scope,
		email: row.email,
		name: row.name,
		role: row.role,
		locale: row.locale,
		ref: row.ref,
		type: row.type,
		codeHash: row.codeHash,
		invitedBy: row.invitedBy as Id | null,
		status: row.status,
		version: row.version,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		expiresAt: row.expiresAt,
		acceptedBy: row.acceptedBy as Id | null,
		acceptedAt: row.acceptedAt,
		revokedAt: row.revokedAt,
		revokedBy: row.revokedBy,
		resentBy: row.resentBy,
	};
}

/** The patch without its absent keys: a key set to `undefined` is absent, never an erasure. */
export function definedOnly(patch: InvitationPatch): Partial<Row> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	) as Partial<Row>;
}

/** The constraint a unique violation names, or `undefined` for any other error. */
export function uniqueViolation(error: unknown): string | undefined {
	const data = toDataError(error);
	return data instanceof DataError && data.sqlState === '23505'
		? (data.constraint ?? '')
		: undefined;
}

export async function rowById(
	{ db, table }: InvitationsContext,
	id: string,
): Promise<Row | undefined> {
	const [row] = await db.select().from(table).where(eq(table.id, id));
	return row;
}
