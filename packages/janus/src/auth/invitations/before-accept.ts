/** The application's `beforeAccept` hook, asked before anything is claimed. */

import { InvitationRefusedError } from '../../errors/janus-error';
import type { AnyUser, Context } from '../context';
import type { InvitationRecord } from '../port/types';
import { toInvitation } from './to-invitation';

/**
 * Runs `invitations.beforeAccept`, if there is one, on a pending invitation
 * and the user who holds its e-mail, or `null`. Writes nothing: `false` is
 * `INVITATION_REFUSED`, and a failure of the hook is left to surface.
 */
export async function askBeforeAccept(
	settings: NonNullable<Context['config']['invitations']>,
	pending: InvitationRecord,
	holder: AnyUser | null,
	where: string,
): Promise<void> {
	if (settings.beforeAccept === null) return;
	const proceed = await settings.beforeAccept({
		invitation: toInvitation(pending, settings.types[0]),
		user: holder === null ? null : { id: holder.id, type: holder.type },
	});
	if (!proceed) {
		throw new InvitationRefusedError(
			`${where}: the application refused this acceptance; the invitation is still pending`,
		);
	}
}
