/** A link flow's callback: the signed-in user who started it links the account. */

import { UserInactiveError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import { getRecord, toUser } from '../context';
import { accountTaken, attachLink, toSocialLink } from './attach';
import { afterFlow, type Ending } from './finish';

/**
 * Links the identity to the user the flow belongs to. **No e-mail match is
 * required**: the user is signed in, and chose to link. An account already
 * theirs answers `linked` with no write and no event; one that is another
 * user's is `SOCIAL_ACCOUNT_TAKEN`.
 */
export async function completeLink(
	ending: Ending,
	userId: string,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type, returnTo, stepUp, where } = ending;
	const record = await getRecord(context, userId, type.name, where);
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
			...afterFlow(ending),
		});
	}
	const attached = await attachLink(context, record, provider, identity);
	if (attached.taken) throw accountTaken(ending, provider);
	return {
		status: 'linked' as const,
		user: toUser(record),
		link: toSocialLink(attached.link),
		returnTo,
		stepUp,
	};
}
