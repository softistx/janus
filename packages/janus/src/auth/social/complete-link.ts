/** A link flow's callback: the signed-in user who started it links the account. */

import { SocialError, UserInactiveError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import { type Context, findRecord, getRecord, toUser } from '../context';
import { emit } from '../events';
import type { SocialLinkRecord, UserRecord } from '../port/types';
import { accountTaken, attachLink, linkStore, toSocialLink } from './attach';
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
 * record read here, after the provider answered, decides — and it is read
 * once more after the link is written: a proof landing in between drops the
 * links it lists, so this one is taken back if it came too late to be listed.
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
	const provedSince = (user: UserRecord) =>
		user.emailVerifiedAt !== null &&
		user.emailVerifiedAt.getTime() > flow.startedAt.getTime();
	const tooLate = () =>
		new SocialError(
			'FLOW_MISMATCH',
			`${where}: the user's e-mail was proved after this link was started — start it again`,
			// As every `FLOW_MISMATCH`: no `returnTo`.
			{ provider, flowSpent: true },
		);
	if (provedSince(record)) throw tooLate();
	const attached = await attachLink(context, record, provider, identity, where);
	if (attached.taken) throw accountTaken(ending, provider);
	// Fail closed: a read that fails takes the link back too, and throws.
	let kept = false;
	try {
		const now = await findRecord(context, record.id, type.name);
		kept = now !== null && !provedSince(now);
	} finally {
		// Settled: a detach failing too must not replace the first error.
		if (!kept && attached.won) {
			await Promise.allSettled([detach(context, record, attached.link)]);
		}
	}
	if (!kept) throw tooLate();
	return {
		status: 'linked' as const,
		user: toUser(context, record),
		link: toSocialLink(attached.link),
		profile: profileOf(identity),
		returnTo,
		stepUp,
	};
}

/** Deletes the link this flow just wrote, with `user.socialUnlinked` to answer its `user.socialLinked`. */
async function detach(
	context: Context,
	user: UserRecord,
	{ provider, accountId }: SocialLinkRecord,
): Promise<void> {
	if (await linkStore(context).deleteSocialLink(user.id, provider, accountId)) {
		await emit(context, 'user.socialUnlinked', user, context.clock.now(), {
			provider,
		});
	}
}
