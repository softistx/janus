/** `confirmSecondFactor` and `recoverSecondFactor`: redeem a sign-in's challenge. */

import type { SignedIn } from '@softistx/janus';
import { deviceOf } from '../../device';
import { rethrown } from '../../errors';
import { requestOf } from '../../surface/request';
import { signedInAnswer } from '../../surface/signed-in';
import type { AnyUser, SecondFactorResolvers, SignedInOut } from '../types';
import type { Deps, DepsSource } from './deps';

type Mutations = SecondFactorResolvers['Mutation'];

/** The sign-in answered: cookies set, or the token answered; the shape of `SecondFactorSignedIn`. */
function signedIn(
	deps: Deps,
	request: Request,
	done: SignedIn<AnyUser>,
	recoveryCodesLeft: number | null,
	method: SignedInOut['method'],
): SignedInOut {
	return {
		...signedInAnswer(deps, request, done),
		recoveryCodesLeft,
		method,
	};
}

/** `confirmSecondFactor`: redeems a sign-in's challenge with the app's code. */
export function confirmSecondFactor(
	source: DepsSource,
): Mutations['confirmSecondFactor'] {
	return async (_, { challenge, code }, ctx) => {
		const deps = await source(ctx);
		const request = requestOf(ctx, 'secondFactorResolvers');
		const done = await deps.api.secondFactor
			.confirm(
				challenge,
				code,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, null, 'totp');
	};
}

/** `recoverSecondFactor`: redeems it with a recovery code. */
export function recoverSecondFactor(
	source: DepsSource,
): Mutations['recoverSecondFactor'] {
	return async (_, { challenge, recoveryCode }, ctx) => {
		const deps = await source(ctx);
		const request = requestOf(ctx, 'secondFactorResolvers');
		const done = await deps.api.secondFactor
			.recover(
				challenge,
				recoveryCode,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, done.recoveryCodesLeft, 'recovery');
	};
}
