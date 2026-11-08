/** The `auth.invitations` surface: issue, resend, revoke, list, preview, accept. */

import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type { InvitationsApi } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { typeApi } from '../users/type-api';
import { acceptInvitation } from './accept';
import { changePending } from './change-pending';
import { emitInvitation } from './events';
import { issueInvitation } from './issue';
import { limitReached } from './limit';
import { readApi } from './read';
import { toInvitation } from './to-invitation';

/** The `invitations` of an instance whose `janus()` was given `invitations`. */
export function invitationsApi(
	context: Context,
	invitations: InvitationStore,
): InvitationsApi['invitations'] {
	const settings = context.config.invitations;
	if (settings === null) {
		throw new TypeError('janus: invitationsApi needs janus({ invitations })');
	}
	const { clock } = context;
	// The invited user type's flows, built when the first invitation is accepted.
	let typed: AnyTypeApi | undefined;
	const invited = () => {
		const type = context.config.types.get(settings.type);
		if (type === undefined) throw new TypeError('janus: invitations.type');
		typed ??= typeApi(context, type);
		return { api: typed, type };
	};

	return {
		async issue(input) {
			return issueInvitation(context, settings, invitations, input);
		},

		async resend(input) {
			const code = mintSecret();
			const { record, now } = await changePending(
				invitations,
				clock,
				'invitations.resend',
				input,
				(at) => ({
					codeHash: hashSecret(code),
					expiresAt: new Date(at.getTime() + settings.lifetimeMs),
				}),
				// A lapsed invitation no longer counts toward the limit: reviving one
				// takes a place, so it needs room like an issue does.
				async (found, at) => {
					if (settings.maxPending === null) return;
					if (found.expiresAt.getTime() > at.getTime()) return;
					const pending = await invitations.countPendingInvitations(
						found.scope,
						at,
					);
					if (pending >= settings.maxPending) {
						throw limitReached('invitations.resend', settings);
					}
				},
			);
			await emitInvitation(settings.events, 'invitation.resent', record, now);
			return { invitation: toInvitation(record), code };
		},

		async revoke(input) {
			const { record, now } = await changePending(
				invitations,
				clock,
				'invitations.revoke',
				input,
				(at) => ({ status: 'revoked', revokedAt: at }),
			);
			await emitInvitation(settings.events, 'invitation.revoked', record, now);
			return toInvitation(record);
		},

		async accept(input) {
			const { api, type } = invited();
			return acceptInvitation(context, settings, invitations, api, type, input);
		},

		...readApi(invitations, clock, () => invited().api),
	};
}
