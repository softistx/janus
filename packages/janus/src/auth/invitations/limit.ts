/** The refusal for a scope at its `maxPending`, shared by `issue` and `resend`. */

import { InvitationLimitError } from '../../errors/janus-error';
import type { Context } from '../context';

type Settings = NonNullable<Context['config']['invitations']>;

export function limitReached(
	where: string,
	settings: Settings,
): InvitationLimitError {
	return new InvitationLimitError(
		`${where}: the scope already holds ${settings.maxPending} pending invitations — revoke one first`,
		settings.maxPending === null ? {} : { maxActive: settings.maxPending },
	);
}
