/** The claim on an invitation `accept` and `acceptAs` make, and its release. */

import {
	InvitationInvalidError,
	type InvitationRefusal,
} from '../../errors/janus-error';
import type { Clock } from '../../time/clock';
import type { InvitationRecord, InvitationStore } from '../port/types';
import { writeUnderVersion } from './write';

/**
 * The refusal for every code that cannot be accepted: one code, `INVITATION_INVALID`,
 * with `reason` saying why when the invitation is known (`unknown` otherwise,
 * and for what nothing may tell from an unknown code: an inactive account,
 * a login taken, a claim lost to a concurrent write).
 */
export function invalidCode(
	where: string,
	reason: InvitationRefusal = 'unknown',
): InvitationInvalidError {
	return new InvitationInvalidError(
		`${where}: this code names no pending invitation`,
		{ field: 'code', reason },
	);
}

/** Why a record cannot be used: `accepted` or `revoked` by its status, `expired` when pending past its lifetime, `null` when it can. */
export function refusalOf(
	clock: Clock,
	found: InvitationRecord,
): InvitationRefusal | null {
	if (found.status === 'accepted') return 'accepted';
	if (found.status === 'revoked') return 'revoked';
	if (found.status !== 'pending') return 'unknown';
	return found.expiresAt.getTime() <= clock.now().getTime() ? 'expired' : null;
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
	acceptedBy?: InvitationRecord['acceptedBy'],
): Promise<InvitationRecord> {
	const now = clock.now();
	const pending = pendingRecord(clock, found, where);
	const written = await writeUnderVersion(invitations, pending, {
		updatedAt: now,
		status: 'accepted',
		acceptedAt: now,
		...(acceptedBy === undefined ? {} : { acceptedBy }),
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
	if (found === null) throw invalidCode(where);
	const refusal = refusalOf(clock, found);
	if (refusal !== null) throw invalidCode(where, refusal);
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
