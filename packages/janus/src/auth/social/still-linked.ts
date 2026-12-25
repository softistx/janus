/**
 * Reading again, after a social sign-in wrote its session, the link it rests
 * on.
 */

import { SocialError } from '../../errors/janus-error';
import type { Id } from '../../ids/id';
import type { AnyUser } from '../context';
import { takeBack } from '../password-written';
import type { SocialLinkRecord, UserRecord } from '../port/types';
import type { SignInResult } from '../types';
import { linkStore } from './attach';
import type { Ending } from './finish';
import { isFormerLink, refuseFormerLink } from './former-link';

/**
 * Refuses the sign-in, and takes its session or challenge back, unless the
 * provider account is still linked to `userId`, by a link the user's
 * `socialLinksSince` does not refuse (`./former-link`).
 *
 * Whoever removes a link deletes it and then, to end what it opened, revokes
 * the sessions (`./replace-holder`); a sign-in writes its session and then
 * reads the link here. Each reads after its own write, so whichever order they
 * interleave in, one of the two sees the other. A read that fails takes the
 * session back too, and throws. A take-back that fails is settled: what is
 * thrown stays the read's failure, or the refusal, and the session or
 * challenge left was never handed to anyone.
 */
export async function requireStillLinked(
	ending: Ending,
	link: {
		readonly provider: string;
		readonly accountId: string;
		readonly userId: Id;
	},
	result: SignInResult<AnyUser>,
): Promise<void> {
	const { context, where } = ending;
	const { provider, accountId, userId } = link;
	let kept = false;
	let former: { user: UserRecord; link: SocialLinkRecord } | null = null;
	try {
		const now = await linkStore(context).findSocialLink(provider, accountId);
		if (now?.userId === userId) {
			// Read now: a first proof may have landed since the sign-in read it.
			const user = await context.store.users.findUser(userId);
			if (user !== null && isFormerLink(now, user)) {
				former = { user, link: now };
			} else kept = true;
		}
	} finally {
		// Settled: a take-back failing too must not replace the first error.
		if (!kept) await Promise.allSettled([takeBack(context, result)]);
	}
	if (former !== null) {
		throw await refuseFormerLink(context, former.user, former.link, where);
	}
	if (!kept) {
		throw new SocialError(
			'FLOW_MISMATCH',
			`${where}: the link this sign-in went through was removed while it ran — start it again`,
			// As every `FLOW_MISMATCH`: no `returnTo`.
			{ provider, flowSpent: true },
		);
	}
}
