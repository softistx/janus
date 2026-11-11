import type {
	InvitationFilter,
	InvitationRecord,
	InvitationStore,
} from '@softistx/janus';
import { and, asc, count, desc, eq, gt, lt } from 'drizzle-orm';
import { type InvitationsContext, rowById, toRecord } from './records';

type ListQuery = Parameters<InvitationStore['listScopeInvitations']>[1];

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

export async function listScopeInvitations(
	{ db, table }: InvitationsContext,
	scope: string,
	{ status, first, after, role, ref, order }: ListQuery,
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
	{ status, role, ref }: InvitationFilter,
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
