/** A user matched by the identity's e-mail: linked, and signed in, when both sides vouch for it. */

import { SocialError, UserInactiveError } from '../../errors/janus-error';
import { normalizeEmail, type SocialIdentity } from '../config';
import { emailOf, getRecord } from '../context';
import type { UserRecord } from '../port/types';
import { accountTaken, attachLink } from './attach';
import { afterFlow, type Ending, finishSocial } from './finish';
import { profileOf } from './profile';
import { allowsReplacing, replaceHolder } from './replace-holder';

/**
 * Links a user matched by e-mail, and signs them in — **only when the
 * provider and the local account both vouch for the address**; either
 * unverified is `EMAIL_NOT_VERIFIED_FOR_LINK` and nothing is linked.
 *
 * One exception, which the type opts into (`social.unverifiedHolder`): the
 * provider vouches, the account never proved the address, and the policy
 * answers `'replace'`. The provider's proof is then the first proof of the
 * address (`./replace-holder`), and the answer says `replaced: true`. The
 * record read by id decides, not the one handed in: it must still be
 * unproved and still hold the provider's e-mail, and an inactive user is
 * refused before anything of theirs is dropped.
 */
export async function linkHolder(
	ending: Ending,
	holder: UserRecord,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type, where } = ending;
	const unverified = () =>
		new SocialError(
			'EMAIL_NOT_VERIFIED_FOR_LINK',
			`${where}: a user holds this e-mail, and the provider or the account does not vouch for it — sign in another way, then link the account`,
			afterFlow(ending, provider),
		);
	if (!identity.emailVerified) throw unverified();
	const replacing = holder.emailVerifiedAt === null;
	if (
		replacing &&
		!(await allowsReplacing(ending, holder, provider, identity))
	) {
		throw unverified();
	}
	// Read again by id: the record handed in may be a login lookup's.
	const read = await getRecord(context, holder.id, holder.type, where);
	if (!read.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: read.id,
			userType: read.type,
			...afterFlow(ending),
		});
	}
	let record = read;
	if (read.emailVerifiedAt === null) {
		// Unproved since the lookup, or holding another address by now: the
		// policy was not asked about this record, so nothing is replaced.
		const held = emailOf(type, read.fields);
		if (
			!replacing ||
			identity.email === null ||
			held === null ||
			normalizeEmail(held) !== normalizeEmail(identity.email)
		) {
			throw unverified();
		}
		record = await replaceHolder(ending, read);
	}
	const attached = await attachLink(
		context,
		record,
		provider,
		identity,
		ending.where,
	);
	if (attached.taken) throw accountTaken(ending, provider);
	return finishSocial(ending, record, {
		provider,
		accountId: identity.accountId,
		created: false,
		linked: attached.won,
		replaced: record !== read,
		profile: profileOf(identity),
	});
}
