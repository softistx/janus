/** The `auth.invitations` surface: issue, resend, revoke, list, preview, accept, acceptAs. */

import type { Context } from '../context';
import type { InvitationStore } from '../port/types';
import type { InvitationsApi } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { typeApi } from '../users/type-api';
import { acceptInvitation } from './accept';
import { acceptInvitationAs } from './accept-as';
import { changePending } from './change-pending';
import { emitInvitation } from './events';
import { importHistory } from './history';
import type { InvitedType } from './invited-type';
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
	// Each invited user type's flows, built when one of its invitations is first read or accepted.
	const typed = new Map<string, AnyTypeApi>();
	const invited: InvitedType = (name) => {
		const type = context.config.types.get(name);
		if (type === undefined) throw new TypeError('janus: invitations.type');
		let api = typed.get(name);
		if (api === undefined) {
			api = typeApi(context, type);
			typed.set(name, api);
		}
		return { api, type };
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
			return toInvitation(record, settings.types[0]);
		},

		async importHistory(records, options) {
			return importHistory(context, settings, invitations, records, options);
		},

		async accept(input) {
			return acceptInvitation(context, settings, invitations, invited, input);
		},

		async acceptAs(input) {
			return acceptInvitationAs(context, settings, invitations, invited, input);
		},

		...readApi(invitations, clock, settings, invited),
	};
}
