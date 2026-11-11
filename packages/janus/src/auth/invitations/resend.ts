/** `resend`: a pending invitation gets a new code and lifetime; a lapsed one needs a place. */

import type { Context } from '../context';
import type { InvitationRecord, InvitationStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type { IssuedInvitation } from '../types';
import { changePending } from './change-pending';
import { emitInvitation } from './events';
import { limitReached } from './limit';
import { toInvitation } from './to-invitation';
import { writeUnderVersion } from './write';

type Settings = NonNullable<Context['config']['invitations']>;

const WHERE = 'invitations.resend';

export async function resendInvitation(
	context: Context,
	settings: Settings,
	invitations: InvitationStore,
	input: {
		readonly id: string;
		readonly scope: string;
		readonly by?: string;
	},
): Promise<IssuedInvitation> {
	const { clock } = context;
	const code = mintSecret();
	// The record as it was when it had lapsed, of the attempt that wrote.
	let lapsed = null as InvitationRecord | null;
	const { record, now } = await changePending(
		invitations,
		clock,
		WHERE,
		input,
		(at) => ({
			codeHash: hashSecret(code),
			expiresAt: new Date(at.getTime() + settings.lifetimeMs),
			resentBy: input.by ?? null,
		}),
		// A lapsed invitation no longer counts toward the limit: reviving one
		// takes a place, so it needs room like an issue does.
		async (found, at) => {
			// Each attempt reads the invitation again: a retry may find it live.
			lapsed = null;
			if (settings.maxPending === null) return;
			if (found.expiresAt.getTime() > at.getTime()) return;
			lapsed = found;
			const pending = await invitations.countPendingInvitations(
				found.scope,
				at,
			);
			if (pending >= settings.maxPending) throw limitReached(WHERE, settings);
		},
	);
	// The count before the write stays as the race guard: two revivals (or a
	// revival and an issue) racing at the limit both write, both count the
	// other, and both are put back lapsed and refused.
	const revived = lapsed;
	if (revived !== null && settings.maxPending !== null) {
		const pending = await invitations.countPendingInvitations(
			record.scope,
			now,
		);
		if (pending > settings.maxPending) {
			await writeUnderVersion(invitations, record, {
				updatedAt: clock.now(),
				codeHash: revived.codeHash,
				expiresAt: revived.expiresAt,
				resentBy: revived.resentBy ?? null,
			});
			throw limitReached(WHERE, settings);
		}
	}
	await emitInvitation(
		settings.events,
		'invitation.resent',
		record,
		now,
		input.by,
	);
	return { invitation: toInvitation(record, settings.types[0]), code };
}
