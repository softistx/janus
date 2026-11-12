import type {
	InvitationFilter,
	InvitationRecord,
	InvitationStore,
} from '@softistx/janus';
import type { Filter } from 'mongodb';
import { keyOf, where } from '../partition';
import {
	type InvitationDocument,
	type InvitationsContext,
	toRecord,
} from './records';

type ListQuery = Parameters<InvitationStore['listScopeInvitations']>[1];

/**
 * The lapsed filter as a clause: lapsed is `pending` with `expiresAt` at or
 * before `now`, so `'exclude'` is the negation, which keeps every other record.
 */
function lapsedClause(
	lapsed: InvitationFilter['lapsed'],
): Filter<InvitationDocument> {
	if (lapsed === null || lapsed === undefined) return {};
	const isLapsed: Filter<InvitationDocument> = {
		status: 'pending',
		expiresAt: { $lte: lapsed.now },
	};
	// Wrapped, so its `status` never replaces the status filter's.
	return lapsed.mode === 'only' ? { $and: [isLapsed] } : { $nor: [isLapsed] };
}

export async function findInvitation(
	{ collection, partition }: InvitationsContext,
	id: string,
): Promise<InvitationRecord | null> {
	const found = await collection.findById(keyOf(partition, id));
	return found === undefined ? null : toRecord(found, partition);
}

export async function findInvitationByCodeHash(
	{ collection, partition }: InvitationsContext,
	codeHash: string,
): Promise<InvitationRecord | null> {
	const found = await collection.raw.findOne({ codeHash, ...where(partition) });
	return found === null ? null : toRecord(found, partition);
}

/** Served by the `pendingUnique` index: its filter is `status: 'pending'`. */
export async function findPendingInvitation(
	{ collection, partition }: InvitationsContext,
	scope: string,
	email: string,
): Promise<InvitationRecord | null> {
	const found = await collection.raw.findOne({
		...where(partition),
		scope,
		email,
		status: 'pending',
	});
	return found === null ? null : toRecord(found, partition);
}

export async function listScopeInvitations(
	{ collection, partition }: InvitationsContext,
	scope: string,
	{ status, first, after, role, ref, order, lapsed }: ListQuery,
): Promise<{ items: InvitationRecord[]; nextCursor: string | null }> {
	const desc = order === 'desc';
	// One more than the page, to know whether another follows.
	const found = await collection.raw
		.find({
			...where(partition),
			scope,
			...(status === null ? {} : { status }),
			...(role == null ? {} : { role }),
			...(ref == null ? {} : { ref }),
			...lapsedClause(lapsed),
			...(after === null
				? {}
				: {
						_id: desc
							? { $lt: keyOf(partition, after) }
							: { $gt: keyOf(partition, after) },
					}),
		})
		.sort({ _id: desc ? -1 : 1 })
		.limit(first + 1)
		.toArray();
	const items = found
		.slice(0, first)
		.map((document) => toRecord(document, partition));
	const last = items.at(-1);

	return {
		items,
		nextCursor: found.length > first && last !== undefined ? last.id : null,
	};
}

export function countScopeInvitations(
	{ collection, partition }: InvitationsContext,
	scope: string,
	{ status, role, ref, lapsed }: InvitationFilter,
): Promise<number> {
	return collection.raw.countDocuments({
		...where(partition),
		scope,
		...(status === null ? {} : { status }),
		...(role === null ? {} : { role }),
		...(ref === null ? {} : { ref }),
		...lapsedClause(lapsed),
	});
}

export function countPendingInvitations(
	{ collection, partition }: InvitationsContext,
	scope: string,
	now: Date,
): Promise<number> {
	return collection.raw.countDocuments({
		...where(partition),
		scope,
		status: 'pending',
		expiresAt: { $gt: now },
	});
}
