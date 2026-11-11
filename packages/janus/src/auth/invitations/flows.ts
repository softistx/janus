/** The `auth.invitations` surface: issue, resend, revoke, list, preview, accept. */

import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import type { InvitationsApi } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { typeApi } from '../users/type-api';
import { acceptInvitation } from './accept';
import { changePending } from './change-pending';
import { emitInvitation } from './events';
import { issueInvitation } from './issue';
import { readApi } from './read';
import { resendInvitation } from './resend';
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
			return resendInvitation(context, settings, invitations, input);
		},

		async revoke(input) {
			const { record, now } = await changePending(
				invitations,
				clock,
				'invitations.revoke',
				input,
				(at) => ({
					status: 'revoked',
					revokedAt: at,
					revokedBy: input.by ?? null,
				}),
			);
			await emitInvitation(
				settings.events,
				'invitation.revoked',
				record,
				now,
				input.by,
			);
			return toInvitation(record);
		},

		async accept(input) {
			const { api, type } = invited();
			return acceptInvitation(context, settings, invitations, api, type, input);
		},

		...readApi(invitations, clock, () => invited().api),
	};
}
