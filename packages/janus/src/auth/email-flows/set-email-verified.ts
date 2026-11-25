/**
 * `setEmailVerified`: the flag alone, for an administrator who checked the
 * address out of band. Nothing of `proveFirst`'s takeover-proofing runs.
 */

import { NotFoundError } from '../../errors/janus-error';
import type { At } from '../at';
import type { ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	emailOf,
	toUser,
	writeUser,
} from '../context';
import { emit } from '../events';
import type { VerifyEmailApi } from '../types';

/**
 * Sets `emailVerified` to `true` (stamping `emailVerifiedAt` with the clock)
 * or back to `false`, in one write under the version read, and touches
 * nothing else: the password, avatar and second factor stay, and no session,
 * API key or token is revoked or spent. Marking a user with no e-mail verified
 * is `NOT_FOUND`, as sending them a link is. A flag already as asked is no write
 * and no event. Sends `user.emailVerified` when it turned the flag on;
 * turning it off has no event, as no event type reports it.
 */
export function setEmailVerifiedFlow(
	context: Context,
	type: ResolvedType,
	at: At,
): VerifyEmailApi<AnyUser>['setEmailVerified'] {
	return async (user, verified, options) => {
		let turnedOn = false;
		const written = await writeUser(
			context,
			user,
			type,
			options,
			at('setEmailVerified'),
			(record, now) => {
				const wanted = verified === true;
				if (wanted && emailOf(type, record.fields) === null) {
					throw new NotFoundError(
						`${at('setEmailVerified')}: the user has no e-mail`,
						{
							userId: record.id,
							userType: type.name,
							operation: at('setEmailVerified'),
						},
					);
				}
				if ((record.emailVerifiedAt !== null) === wanted) return null;
				turnedOn = wanted;
				return { emailVerifiedAt: wanted ? now : null };
			},
		);
		if (turnedOn) {
			await emit(context, 'user.emailVerified', written, written.updatedAt);
		}
		return toUser(context, written);
	};
}
