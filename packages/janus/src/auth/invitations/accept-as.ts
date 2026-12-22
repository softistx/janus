/** `invitations.acceptAs`: a user who is already signed in takes an invitation sent to their address. */

import { InvitationRefusedError } from '../../errors/janus-error';
import type { Context } from '../context';
import { refId } from '../context/user';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import type { InvitationAcceptedAs, InvitationsApi } from '../types';
import { askBeforeAccept } from './before-accept';
import { claim, invalidCode, pendingRecord, release } from './claim';
import { emitInvitation } from './events';
import { isCode } from './input';
import { configuredType, type InvitedType } from './invited-type';
import { toInvitation } from './to-invitation';

const WHERE = 'invitations.acceptAs';

type Settings = NonNullable<Context['config']['invitations']>;
type AcceptAsInput = Parameters<InvitationsApi['invitations']['acceptAs']>[0];

export async function acceptInvitationAs(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	invited: InvitedType,
	input: AcceptAsInput,
): Promise<InvitationAcceptedAs> {
	const { clock } = context;
	const code: unknown = input?.code;
	if (!isCode(code)) throw invalidCode(WHERE);
	// What is claimed is the record this code named: a `resend` or a `revoke` from here on moves its version.
	const found = await invitations.findInvitationByCodeHash(hashSecret(code));
	const name = found === null ? null : configuredType(settings, found);
	if (name === null) throw invalidCode(WHERE);
	const pending = pendingRecord(clock, found, WHERE);

	// Found by the invited address, as everywhere else, so never compared by hand.
	const user = await invited(name).api.findByEmail(pending.email);
	if (user === null || user.id !== refId(input.user)) {
		throw refused(
			'the invitation was sent to another address than this user’s',
		);
	}
	// Nothing tells a deactivated account from a spent code, as in `accept`.
	if (!user.active) throw invalidCode(WHERE);
	if (!user.emailVerified) throw refused("this user's e-mail is not verified");
	await askBeforeAccept(settings, pending, user, WHERE);

	// The acceptor is written with the claim: one write, one version to release under.
	const claimed = await claim(invitations, clock, pending, WHERE, user.id);
	const invitation = toInvitation(claimed, settings.types[0]);
	// `allSettled` rather than a `catch`: the core keeps none around a store call.
	const [joined] = await Promise.allSettled([
		(async () =>
			settings.onAccepted({
				invitation,
				user: { id: user.id, type: user.type },
			}))(),
	]);
	if (joined.status === 'rejected') {
		// Under the version this claim wrote, so no other claim can be released.
		await release(invitations, clock, claimed);
		throw joined.reason;
	}
	await emitInvitation(
		settings.events,
		'invitation.accepted',
		claimed,
		claimed.updatedAt,
	);
	return { user, invitation };
}

/** `INVITATION_REFUSED` for a user who may not take this invitation; nothing was written. */
function refused(why: string): InvitationRefusedError {
	return new InvitationRefusedError(
		`${WHERE}: ${why}; the invitation is still pending`,
	);
}
