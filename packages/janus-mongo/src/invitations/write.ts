import {
	type InvitationPatch,
	type InvitationRecord,
	StoreConflict,
} from '@softistx/janus';
import { settle, unexpectedDuplicate } from '../translate';
import {
	definedOnly,
	type InvitationsContext,
	onPendingIndex,
	toDocument,
	toRecord,
} from './records';

export async function insertInvitation(
	{ collection }: InvitationsContext,
	record: InvitationRecord,
): Promise<boolean> {
	const outcome = await settle(collection.raw.insertOne(toDocument(record)));
	if (!('duplicate' in outcome)) return true;

	// Idempotent under retry: an invitation with this id is already there.
	if ((await collection.findById(record.id)) !== undefined) return true;
	if (onPendingIndex(outcome.duplicate.keyPattern)) return false;
	throw unexpectedDuplicate(
		'invitations',
		'insertInvitation',
		outcome.duplicate,
	);
}

export async function updateInvitation(
	{ collection }: InvitationsContext,
	id: string,
	ifVersion: number,
	patch: InvitationPatch,
): Promise<InvitationRecord | null> {
	const outcome = await settle(
		collection.raw.findOneAndUpdate(
			{ _id: id, version: ifVersion },
			{ $set: definedOnly(patch), $inc: { version: 1 } },
			{ returnDocument: 'after' },
		),
	);
	if ('duplicate' in outcome) {
		if (!onPendingIndex(outcome.duplicate.keyPattern)) {
			throw unexpectedDuplicate(
				'invitations',
				'updateInvitation',
				outcome.duplicate,
			);
		}
		throw new StoreConflict(
			'pending',
			'updateInvitation: another pending invitation holds this scope and address',
			{ operation: 'updateInvitation', cause: outcome.duplicate },
		);
	}
	if (outcome.written !== null) return toRecord(outcome.written);

	// No match: the id is absent, or the version moved.
	const current = await collection.findById(id);
	if (current === undefined) return null;
	throw new StoreConflict(
		'version',
		`updateInvitation: expected version ${ifVersion}, found ${current.version}`,
		{
			expectedVersion: ifVersion,
			actualVersion: current.version,
			operation: 'updateInvitation',
		},
	);
}

export async function deleteScopeInvitations(
	{ collection }: InvitationsContext,
	scope: string,
): Promise<number> {
	const result = await collection.raw.deleteMany({ scope });
	return result.deletedCount;
}
