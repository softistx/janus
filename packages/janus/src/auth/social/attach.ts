/** Writing a link: atomic, answering whether this call won the pair. */

import { SocialError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import type { Context } from '../context';
import { emit } from '../events';
import type {
	SocialLinkRecord,
	SocialLinkStore,
	UserRecord,
} from '../port/types';
import type { SocialLink } from '../types';
import { afterFlow, type Ending } from './finish';
import { isFormerLink, refuseFormerLink } from './former-link';
import { profileOf } from './profile';

/** The wired link store: `janus()` refused to start without it. */
export function linkStore(context: Context): SocialLinkStore {
	const store = context.store.socialLinks;
	if (store === undefined) {
		throw new TypeError('janus: social needs store.socialLinks');
	}
	return store;
}

/** A link as the application sees it. */
export function toSocialLink(record: SocialLinkRecord): SocialLink {
	return {
		provider: record.provider,
		accountId: record.accountId,
		email: record.email,
		linkedAt: new Date(record.createdAt.getTime()),
	};
}

/** What attaching a link answered: the link, and whether this call wrote it. */
export type Attached =
	| {
			readonly taken: false;
			readonly link: SocialLinkRecord;
			readonly won: boolean;
	  }
	| { readonly taken: true };

/** A pair already stored: theirs as it is, or somebody else's. */
async function existing(
	context: Context,
	user: UserRecord,
	link: SocialLinkRecord,
	where: string,
): Promise<Attached> {
	if (link.userId !== user.id) return { taken: true };
	if (isFormerLink(link, user)) {
		throw await refuseFormerLink(context, user, link, where);
	}
	return { taken: false, link, won: false };
}

/**
 * Links `identity` to `user` unless the pair belongs to somebody else
 * (`taken`). A pair already theirs is answered as it is, with no write and no
 * event, unless it is a former link (`./former-link`): refused. A new link sends `user.socialLinked`, once the write landed.
 */
export async function attachLink(
	context: Context,
	user: UserRecord,
	provider: string,
	identity: SocialIdentity,
	where: string,
): Promise<Attached> {
	const store = linkStore(context);
	const held = await store.findSocialLink(provider, identity.accountId);
	if (held !== null) return existing(context, user, held, where);

	const now = context.clock.now();
	// A link written now is never a former one, even by a clock behind the one
	// that wrote the proof.
	const since = user.socialLinksSince;
	const stored = await store.insertSocialLink({
		provider,
		accountId: identity.accountId,
		userId: user.id,
		email: identity.email,
		createdAt: since !== undefined && since > now ? new Date(since) : now,
	});
	// Another call wrote the pair first.
	if (stored.userId !== user.id || isFormerLink(stored, user)) {
		return existing(context, user, stored, where);
	}
	await emit(context, 'user.socialLinked', user, now, {
		provider,
		profile: profileOf(identity),
	});
	return { taken: false, link: stored, won: true };
}

/** `SOCIAL_ACCOUNT_TAKEN`: the account is another user's. */
export function accountTaken(ending: Ending, provider: string): SocialError {
	return new SocialError(
		'SOCIAL_ACCOUNT_TAKEN',
		`${ending.where}: this social account is already linked to another user`,
		afterFlow(ending, provider),
	);
}
