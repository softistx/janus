/**
 * A sign-in flow's callback, once the provider vouched for an identity: the
 * account already linked, a user matched by a verified e-mail, or nobody.
 */

import type { SocialIdentity } from '../config';
import { holderOfEmail } from '../context';
import { accountTaken, linkStore } from './attach';
import { type Ending, finishSocial } from './finish';
import { isFormerLink, refuseFormerLink } from './former-link';
import { linkHolder } from './link-holder';
import { profileOf } from './profile';
import { signUpNew } from './sign-up';

/**
 * Signs in whoever holds the identity's account.
 *
 * 1. A linked account signs in its user — unless the link is older than the
 *    user's `socialLinksSince` (`./former-link`): of this flow's type, else
 *    `SOCIAL_ACCOUNT_TAKEN`; inactive is `USER_INACTIVE`. A link whose user is
 *    gone is deleted and the account treated as new.
 * 2. Otherwise a user of the type holding the identity's e-mail is linked and
 *    signed in — **only when the provider and the local account both vouch for
 *    the address**; either unverified is `EMAIL_NOT_VERIFIED_FOR_LINK`,
 *    unless the type's `social.unverifiedHolder` lets a provider that vouches
 *    replace a user who never proved the address.
 * 3. Otherwise nobody is known: `sign-up.ts`.
 */
export async function signInAccount(
	ending: Ending,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type } = ending;
	const store = linkStore(context);
	const link = await store.findSocialLink(provider, identity.accountId);
	if (link !== null) {
		const record = await context.store.users.findUser(link.userId);
		if (record !== null) {
			if (isFormerLink(link, record)) {
				throw await refuseFormerLink(context, record, link, ending.where);
			}
			if (record.type !== type.name) throw accountTaken(ending, provider);
			return finishSocial(ending, record, {
				provider,
				accountId: identity.accountId,
				created: false,
				linked: false,
				replaced: false,
				profile: profileOf(identity),
				existing: true,
			});
		}
		// The link outlived its user (a sign-up that was taken back mid-race):
		// it belongs to nobody, so it goes, and the account is a stranger's.
		await store.deleteSocialLink(link.userId, provider, identity.accountId);
	}

	const holder =
		identity.email === null
			? null
			: await holderOfEmail(context, type, identity.email);
	if (holder !== null) return linkHolder(ending, holder, provider, identity);
	return signUpNew(ending, provider, identity);
}
