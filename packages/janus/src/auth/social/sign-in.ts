/**
 * A sign-in flow's callback, once the provider vouched for an identity: the
 * account already linked, a user matched by a verified e-mail, or nobody.
 */

import type { SocialIdentity } from '../config';
import { holderOfEmail } from '../context';
import { accountTaken, linkStore } from './attach';
import { type Ending, finishSocial } from './finish';
import { linkHolder } from './link-holder';
import { signUpNew } from './sign-up';

/**
 * Signs in whoever holds the identity's account.
 *
 * 1. A linked account signs in its user: of this flow's type, else
 *    `SOCIAL_ACCOUNT_TAKEN`; inactive is `USER_INACTIVE`.
 * 2. Otherwise a user of the type holding the identity's e-mail is linked and
 *    signed in — **only when the provider and the local account both vouch for
 *    the address**; either unverified is `EMAIL_NOT_VERIFIED_FOR_LINK`.
 * 3. Otherwise nobody is known: `sign-up.ts`.
 */
export async function signInAccount(
	ending: Ending,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type, where } = ending;
	const link = await linkStore(context).findSocialLink(
		provider,
		identity.accountId,
	);
	if (link !== null) {
		const record = await context.store.users.findUser(link.userId);
		if (record === null || record.type !== type.name) {
			throw accountTaken(provider, where);
		}
		return finishSocial(ending, record, { created: false, linked: false });
	}

	const holder =
		identity.email === null
			? null
			: await holderOfEmail(context, type, identity.email);
	if (holder !== null) return linkHolder(ending, holder, provider, identity);
	return signUpNew(ending, provider, identity);
}
