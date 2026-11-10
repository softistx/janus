/** `confirmSecondFactor` and `recoverSecondFactor`: redeem a sign-in's challenge. */

import type { SignedIn } from '@softistx/janus';
import { deviceOf, sendDevice } from '../../device';
import { rethrown } from '../../errors';
import { sendCookie, sendNoStore } from '../../renewal';
import { requestOf } from '../shape';
import type { AnyUser, SecondFactorResolvers, SignedInOut } from '../types';
import type { Deps } from './deps';

type Mutations = SecondFactorResolvers['Mutation'];

/** The sign-in answered: cookies set, or the token answered; the shape of `SecondFactorSignedIn`. */
function signedIn(
	{ auth, answerToken, device }: Deps,
	request: Request,
	done: SignedIn<AnyUser>,
	recoveryCodesLeft: number | null,
): SignedInOut {
	if (answerToken) {
		sendNoStore(request);
	} else {
		sendCookie(request, auth.cookie.serialize(done.token, done.session));
	}
	if (device !== undefined && done.deviceToken !== null) {
		sendDevice(request, done.deviceToken, device);
	}
	return {
		user: done.user,
		token: answerToken ? done.token : null,
		userId: done.user.id,
		expiresAt: done.session.expiresAt.toISOString(),
		newDevice: done.newDevice,
		recoveryCodesLeft,
	};
}

/** `confirmSecondFactor`: redeems a sign-in's challenge with the app's code. */
export function confirmSecondFactor(
	deps: Deps,
): Mutations['confirmSecondFactor'] {
	return async (_, { challenge, code }, ctx) => {
		const request = requestOf(ctx);
		const done = await deps.api.secondFactor
			.confirm(
				challenge,
				code,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, null);
	};
}

/** `recoverSecondFactor`: redeems it with a recovery code. */
export function recoverSecondFactor(
	deps: Deps,
): Mutations['recoverSecondFactor'] {
	return async (_, { challenge, recoveryCode }, ctx) => {
		const request = requestOf(ctx);
		const done = await deps.api.secondFactor
			.recover(
				challenge,
				recoveryCode,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, done.recoveryCodesLeft);
	};
}
