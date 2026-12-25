/**
 * A former link: one older than the first proof a provider made of its user's
 * e-mail (`social.unverifiedHolder: 'replace'`). The replacement deletes it;
 * when that failed, it is never trusted.
 */

import { SocialError } from '../../errors/janus-error';
import type { Context } from '../context';
import { emit } from '../events';
import type { SocialLinkRecord, UserRecord } from '../port/types';
import { linkStore } from './attach';

/**
 * Whether `link` is a former link of `user`: created strictly before
 * `socialLinksSince`, or either date invalid. The new holder's own link may
 * share the millisecond of the proof: it is kept. A link written by a clock
 * behind the proof's is dated `socialLinksSince` (`./attach`).
 */
export function isFormerLink(
	link: Pick<SocialLinkRecord, 'createdAt'>,
	user: Pick<UserRecord, 'socialLinksSince'>,
): boolean {
	const since = user.socialLinksSince;
	// Negated so that an invalid date (`NaN`) counts as former.
	return since !== undefined && !(link.createdAt.getTime() >= since.getTime());
}

/**
 * Deletes a former link, with `user.socialUnlinked` when this call deleted it,
 * and answers the refusal to throw. A failure is settled: the refusal stands
 * whether or not the link went.
 */
export async function refuseFormerLink(
	context: Context,
	user: UserRecord,
	{ provider, accountId }: SocialLinkRecord,
	where: string,
): Promise<SocialError> {
	const drop = async () => {
		if (
			await linkStore(context).deleteSocialLink(user.id, provider, accountId)
		) {
			await emit(context, 'user.socialUnlinked', user, context.clock.now(), {
				provider,
			});
		}
	};
	await Promise.allSettled([drop()]);
	return new SocialError(
		'FLOW_MISMATCH',
		`${where}: the link for this social account is older than the first proof of the user's e-mail, and cannot be used — start it again`,
		// As every `FLOW_MISMATCH`: no `returnTo`.
		{ provider, flowSpent: true },
	);
}
