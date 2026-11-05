/** A user matched by the identity's e-mail: linked, and signed in, when both sides vouch for it. */

import { SocialError, UserInactiveError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import { getRecord } from '../context';
import type { UserRecord } from '../port/types';
import { accountTaken, attachLink } from './attach';
import { afterFlow, type Ending, finishSocial } from './finish';

/**
 * Links a user matched by e-mail, and signs them in — **only when the
 * provider and the local account both vouch for the address**; either
 * unverified is `EMAIL_NOT_VERIFIED_FOR_LINK` and nothing is linked.
 */
export async function linkHolder(
	ending: Ending,
	holder: UserRecord,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, where } = ending;
	if (!identity.emailVerified || holder.emailVerifiedAt === null) {
		throw new SocialError(
			'EMAIL_NOT_VERIFIED_FOR_LINK',
			`${where}: a user holds this e-mail, and the provider or the account does not vouch for it — sign in another way, then link the account`,
			afterFlow(ending, provider),
		);
	}
	// Read again by id: the record handed in may be a login lookup's.
	const record = await getRecord(context, holder.id, holder.type, where);
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: record.type,
			...afterFlow(ending),
		});
	}
	const attached = await attachLink(context, record, provider, identity);
	if (attached.taken) throw accountTaken(ending, provider);
	return finishSocial(ending, record, {
		provider,
		created: false,
		linked: attached.won,
	});
}
