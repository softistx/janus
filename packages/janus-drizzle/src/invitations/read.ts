import type {
	InvitationFilter,
	InvitationRecord,
	InvitationStore,
} from '@softistx/janus';
import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	lt,
	lte,
	ne,
	or,
	type SQL,
	sql,
} from 'drizzle-orm';
import { type InvitationsContext, rowById, toRecord } from './records';

type ListQuery = Parameters<InvitationStore['listScopeInvitations']>[1];

/**
 * The lapsed filter as a condition: lapsed is `pending` with `expiresAt` at or
 * before `now`, so `'exclude'` is the negation, which keeps every other record.
 */
function lapsedClause(
	table: InvitationsContext['table'],
	lapsed: InvitationFilter['lapsed'],
): SQL | undefined {
	if (lapsed === null || lapsed === undefined) return undefined;
	if (lapsed.mode === 'only') {
		return and(eq(table.status, 'pending'), lte(table.expiresAt, lapsed.now));
	}
	return or(ne(table.status, 'pending'), gt(table.expiresAt, lapsed.now));
}

export async function findInvitation(
	context: InvitationsContext,
	id: string,
): Promise<InvitationRecord | null> {
	const row = await rowById(context, id);
	return row === undefined ? null : toRecord(row);
}

export async function findInvitationByCodeHash(
	{ db, table }: InvitationsContext,
	codeHash: string,
): Promise<InvitationRecord | null> {
	const [row] = await db
		.select()
		.from(table)
		.where(eq(table.codeHash, codeHash));
	return row === undefined ? null : toRecord(row);
}

/**
 * Served by the partial unique index `invitations_pending`. The status is a
 * literal in the SQL, not a bound parameter: a generic cached plan could not
 * prove `status = $3` implies the index predicate and would skip the index.
 */
export async function findPendingInvitation(
	{ db, table }: InvitationsContext,
	scope: string,
	email: string,
): Promise<InvitationRecord | null> {
	const [row] = await db
		.select()
		.from(table)
		.where(
			and(
				eq(table.scope, scope),
				eq(table.email, email),
				sql`${table.status} = 'pending'`,
			),
		)
		.limit(1);
	return row === undefined ? null : toRecord(row);
}

export async function listScopeInvitations(
	{ db, table }: InvitationsContext,
	scope: string,
	{ status, first, after, role, ref, order, lapsed }: ListQuery,
): Promise<{ items: InvitationRecord[]; nextCursor: string | null }> {
	const newestFirst = order === 'desc';
	// One more than the page, to know whether another follows.
	const rows = await db
		.select()
		.from(table)
		.where(
			and(
				eq(table.scope, scope),
				status === null ? undefined : eq(table.status, status),
				role == null ? undefined : eq(table.role, role),
				ref == null ? undefined : eq(table.ref, ref),
				lapsedClause(table, lapsed),
				after === null
					? undefined
					: newestFirst
						? lt(table.id, after)
						: gt(table.id, after),
			),
		)
		.orderBy(newestFirst ? desc(table.id) : asc(table.id))
		.limit(first + 1);
	const items = rows.slice(0, first).map(toRecord);
	const last = items.at(-1);
	return {
		items,
		nextCursor: rows.length > first && last !== undefined ? last.id : null,
	};
}

export async function countScopeInvitations(
	{ db, table }: InvitationsContext,
	scope: string,
	{ status, role, ref, lapsed }: InvitationFilter,
): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(table)
		.where(
			and(
				eq(table.scope, scope),
				status === null ? undefined : eq(table.status, status),
				role === null ? undefined : eq(table.role, role),
				ref === null ? undefined : eq(table.ref, ref),
				lapsedClause(table, lapsed),
			),
		);
	return row?.n ?? 0;
}

export async function countPendingInvitations(
	{ db, table }: InvitationsContext,
	scope: string,
	now: Date,
): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(table)
		.where(
			and(
				eq(table.scope, scope),
				eq(table.status, 'pending'),
				gt(table.expiresAt, now),
			),
		);
	return row?.n ?? 0;
}
