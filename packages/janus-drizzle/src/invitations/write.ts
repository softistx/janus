import { toDataError } from '@softistx/drizzle';
import {
	type InvitationPatch,
	type InvitationRecord,
	StoreConflict,
} from '@softistx/janus';
import { and, eq, lte, sql } from 'drizzle-orm';
import { deleteAndCount } from '../stores/count-deleted';
import {
	INVITATIONS_PENDING_INDEX,
	INVITATIONS_PKEY,
} from '../tables/invitations';
import {
	definedOnly,
	type InvitationsContext,
	type Row,
	rowById,
	toRecord,
	uniqueViolation,
} from './records';

export async function insertInvitation(
	context: InvitationsContext,
	record: InvitationRecord,
): Promise<boolean> {
	try {
		await context.db.insert(context.table).values(record);
		return true;
	} catch (error) {
		const constraint = uniqueViolation(error);
		if (
			constraint !== INVITATIONS_PKEY &&
			constraint !== INVITATIONS_PENDING_INDEX
		) {
			throw error; // the code hash's index, or not a unique violation
		}
		// Idempotent under retry: an invitation with this id is already there.
		if ((await rowById(context, record.id)) !== undefined) return true;
		if (constraint === INVITATIONS_PENDING_INDEX) return false;
		throw error; // an id holder gone since: not an answer
	}
}

export async function updateInvitation(
	context: InvitationsContext,
	id: string,
	ifVersion: number,
	patch: InvitationPatch,
): Promise<InvitationRecord | null> {
	const { db, table } = context;
	let written: Row | undefined;
	try {
		[written] = await db
			.update(table)
			.set({
				...definedOnly(patch),
				version: sql`${table.version} + 1`,
			})
			.where(and(eq(table.id, id), eq(table.version, ifVersion)))
			.returning();
	} catch (error) {
		if (uniqueViolation(error) !== INVITATIONS_PENDING_INDEX) throw error;
		throw new StoreConflict(
			'pending',
			'updateInvitation: another pending invitation holds this scope and address',
			{ operation: 'updateInvitation', cause: toDataError(error) },
		);
	}
	if (written !== undefined) return toRecord(written);

	// No match: the id is absent, or the version moved.
	const current = await rowById(context, id);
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
