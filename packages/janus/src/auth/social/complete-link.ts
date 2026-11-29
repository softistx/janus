/** A link flow's callback: the signed-in user who started it links the account. */

import { SocialError, UserInactiveError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import { getRecord, toUser } from '../context';
import { accountTaken, attachLink, toSocialLink } from './attach';
import { afterFlow, type Ending } from './finish';
import { profileOf } from './profile';
import type { Redeemed } from './redeem';

/**
 * Links the identity to the user the flow belongs to. **No e-mail match is
 * required**: the user is signed in, and chose to link. An account already
 * theirs answers `linked` with no write and no event; one that is another
 * user's is `SOCIAL_ACCOUNT_TAKEN`.
 *
 * A flow started before the user's e-mail was proved is `FLOW_MISMATCH`: a
 * first proof ends what whoever held the account had opened, and a link
 * whose callback was waiting on the provider meanwhile is theirs too. The
 * record read here, after the provider answered, decides.
 */
export async function completeLink(
	ending: Ending,
	flow: Pick<Redeemed, 'startedAt'> & { readonly userId: string },
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type, returnTo, stepUp, where } = ending;
	const record = await getRecord(context, flow.userId, type.name, where);
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
			...afterFlow(ending),
		});
	}
	if (
		record.emailVerifiedAt !== null &&
		record.emailVerifiedAt.getTime() > flow.startedAt.getTime()
	) {
		throw new SocialError(
			'FLOW_MISMATCH',
			`${where}: the user's e-mail was proved after this link was started — start it again`,
			// As every `FLOW_MISMATCH`: no `returnTo`.
			{ provider, flowSpent: true },
		);
	}
	const attached = await attachLink(context, record, provider, identity);
	if (attached.taken) throw accountTaken(ending, provider);
	return {
		status: 'linked' as const,
		user: toUser(context, record),
		link: toSocialLink(attached.link),
		profile: profileOf(identity),
		returnTo,
		stepUp,
	};
}
