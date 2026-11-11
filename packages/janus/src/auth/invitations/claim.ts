/** The claim on an invitation `accept` makes, and its release. */

import { InvitationInvalidError } from '../../errors/janus-error';
import type { Clock } from '../../time/clock';
import type { InvitationRecord, InvitationStore } from '../port/types';
import { writeUnderVersion } from './write';

/** The refusal for every code that cannot be accepted: one answer, nothing to tell them apart. */
export function invalidCode(where: string): InvitationInvalidError {
	return new InvitationInvalidError(
		`${where}: this code names no pending invitation`,
		{ field: 'code' },
	);
}

/**
 * Moves a pending, unlapsed invitation to `accepted` under its version: of
 * concurrent claims on one version exactly one wins, and the others — or an
 * accept racing a `resend` or a `revoke` — are `INVITATION_INVALID`.
 */
export async function claim(
	invitations: InvitationStore,
	clock: Clock,
	found: InvitationRecord | null,
	where: string,
): Promise<InvitationRecord> {
	const now = clock.now();
	const pending = pendingRecord(clock, found, where);
	const written = await writeUnderVersion(invitations, pending, {
		updatedAt: now,
		status: 'accepted',
		acceptedAt: now,
	});
	if (written.moved || written.record === null) throw invalidCode(where);
	return written.record;
}

/** The invitation when it is pending and unlapsed, else the one refusal; writes nothing. */
export function pendingRecord(
	clock: Clock,
	found: InvitationRecord | null,
	where: string,
): InvitationRecord {
	if (
		found === null ||
		found.status !== 'pending' ||
		found.expiresAt.getTime() <= clock.now().getTime()
	) {
		throw invalidCode(where);
	}
	return found;
}

/** Records who accepted, still under the claim. */
export async function recordAcceptor(
	invitations: InvitationStore,
	clock: Clock,
	claimed: InvitationRecord,
	userId: InvitationRecord['acceptedBy'],
	where: string,
): Promise<InvitationRecord> {
	// A version that moved after the claim comes from a write outside Janus
	// (`changePending` refuses a non-pending invitation): the same refusal as a null.
	const written = await writeUnderVersion(invitations, claimed, {
		updatedAt: clock.now(),
		acceptedBy: userId,
	});
	if (written.moved || written.record === null) throw invalidCode(where);
	return written.record;
}

/**
 * Puts a claimed invitation back to `pending`, as it was. Never throws: the
 * failure that made the release necessary is the one the caller sees, so a
 * release that fails too (a store outage, or a newer pending invitation
 * for the same address that took the place meanwhile) is a warning.
 */
export async function release(
	invitations: InvitationStore,
	clock: Clock,
	claimed: InvitationRecord,
): Promise<void> {
	const [released] = await Promise.allSettled([
		invitations.updateInvitation(claimed.id, claimed.version, {
			updatedAt: clock.now(),
			status: 'pending',
			acceptedBy: null,
			acceptedAt: null,
		}),
	]);
	if (released.status === 'rejected') {
		process.emitWarning(
			`janus: invitation ${claimed.id} could not be released after a failed accept: ${
				released.reason instanceof Error
					? released.reason.name
					: typeof released.reason
			}`,
			{ code: 'JANUS_INVITATION_RELEASE_FAILED' },
		);
	}
}
