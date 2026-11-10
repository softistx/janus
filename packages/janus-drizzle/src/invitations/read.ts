import type { InvitationRecord, InvitationStore } from '@softistx/janus';
import { and, asc, count, eq, gt, lte } from 'drizzle-orm';
import { deleteAndCount } from '../stores/count-deleted';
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
	{ status, first, after }: ListQuery,
): Promise<{ items: InvitationRecord[]; nextCursor: string | null }> {
	// One more than the page, to know whether another follows.
	const rows = await db
		.select()
		.from(table)
		.where(
			and(
				eq(table.scope, scope),
				status === null ? undefined : eq(table.status, status),
				after === null ? undefined : gt(table.id, after),
			),
		)
		.orderBy(asc(table.id))
		.limit(first + 1);
	const items = rows.slice(0, first).map(toRecord);
	const last = items.at(-1);
	return {
		items,
		nextCursor: rows.length > first && last !== undefined ? last.id : null,
	};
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

export function deleteScopeInvitations(
	{ db, table }: InvitationsContext,
	scope: string,
): Promise<number> {
	return deleteAndCount(db, table, eq(table.scope, scope));
}

export function deleteExpiredInvitations(
	{ db, table }: InvitationsContext,
	before: Date,
): Promise<number> {
	return deleteAndCount(db, table, lte(table.expiresAt, before));
}
