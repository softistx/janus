import type { InvitationRecord, InvitationStore } from '@softistx/janus';
import { type InvitationsContext, toRecord } from './records';

type ListQuery = Parameters<InvitationStore['listScopeInvitations']>[1];

export async function findInvitation(
	{ collection }: InvitationsContext,
	id: string,
): Promise<InvitationRecord | null> {
	const found = await collection.findById(id);
	return found === undefined ? null : toRecord(found);
}

export async function findInvitationByCodeHash(
	{ collection }: InvitationsContext,
	codeHash: string,
): Promise<InvitationRecord | null> {
	const found = await collection.raw.findOne({ codeHash });
	return found === null ? null : toRecord(found);
}

export async function listScopeInvitations(
	{ collection }: InvitationsContext,
	scope: string,
	{ status, first, after }: ListQuery,
): Promise<{ items: InvitationRecord[]; nextCursor: string | null }> {
	// One more than the page, to know whether another follows.
	const found = await collection.raw
		.find({
			scope,
			...(status === null ? {} : { status }),
			...(after === null ? {} : { _id: { $gt: after } }),
		})
		.sort({ _id: 1 })
		.limit(first + 1)
		.toArray();
	const items = found.slice(0, first).map(toRecord);
	const last = items.at(-1);

	return {
		items,
		nextCursor: found.length > first && last !== undefined ? last.id : null,
	};
}

export function countPendingInvitations(
	{ collection }: InvitationsContext,
	scope: string,
	now: Date,
): Promise<number> {
	return collection.raw.countDocuments({
		scope,
		status: 'pending',
		expiresAt: { $gt: now },
	});
}

export async function deleteScopeInvitations(
	{ collection }: InvitationsContext,
	scope: string,
): Promise<number> {
	const result = await collection.raw.deleteMany({ scope });
	return result.deletedCount;
}
