/** `confirmSecondFactor` and `recoverSecondFactor`: redeem a sign-in's challenge. */

import type { SignedIn } from '@softistx/janus';
import { deviceOf } from '../../device';
import { rethrown } from '../../errors';
import { requestOf } from '../../surface/request';
import { signedInAnswer } from '../../surface/signed-in';
import type {
	AnyUser,
	Context,
	SecondFactorResolvers,
	SignedInOut,
} from '../types';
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

/** The sign-in options of a redeem: the device, and the `signInGuard` bound to the request's context. */
function redeemOptions(deps: Deps, request: Request, ctx: Context) {
	const { signInGuard } = deps.options;
	const device =
		deps.device === undefined ? {} : { device: deviceOf(request, deps.device) };
	return {
		...device,
		...(signInGuard === undefined
			? {}
			: { guard: (user: AnyUser) => signInGuard(user, ctx) }),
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
			.confirm(challenge, code, redeemOptions(deps, request, ctx))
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
			.recover(challenge, recoveryCode, redeemOptions(deps, request, ctx))
			.then(undefined, rethrown);
		return signedIn(deps, request, done, done.recoveryCodesLeft, 'recovery');
	};
}
