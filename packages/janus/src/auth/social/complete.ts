/** `social.complete`: the callback of a sign-in or a link. */

import type { SocialIdentity } from '../config';
import type { Context } from '../context';
import { deviceHint } from '../devices';
import type { Finish } from '../email-sign-in';
import { isMultiFactor } from '../sessions/amr';
import type { SignInOptions } from '../types';
import { completeLink } from './complete-link';
import { federatedMethods } from './federated-amr';
import type { Ending } from './finish';
import { callProvider, checkIdentity } from './provider-call';
import { type Redeemed, redeemFlow } from './redeem';
import { signInAccount } from './sign-in';
import { stepUpOutcome, unsupportedStepUp } from './step-up';

const WHERE = 'social.complete';

/**
 * Completes the flow the cookie holds with the provider's callback.
 *
 * 1. The cookie and the `state` are checked and the flow spent (`redeem.ts`).
 * 2. The provider trades the callback for an identity; whatever it throws
 *    becomes `PROVIDER_ERROR`.
 * 3. A flow that asked for a step-up must have it proven (`step-up.ts`).
 * 4. A link flow links the account to its user (`complete-link.ts`); a
 *    sign-in flow signs in the account's user, a user matched by a verified
 *    e-mail, or a new one (`sign-in.ts`).
 */
export async function completeFlow(
	context: Context,
	finishers: ReadonlyMap<string, Finish>,
	input: {
		readonly callback: URLSearchParams;
		readonly flow: unknown;
		readonly purpose?: unknown;
		readonly current?:
			| { readonly user: { readonly id: string } }
			| null
			| undefined;
	},
	options: SignInOptions | undefined,
) {
	if (!(input?.callback instanceof URLSearchParams)) {
		throw new TypeError(
			`${WHERE}: callback must be the URLSearchParams of the callback URL — new URL(request.url).searchParams`,
		);
	}
	const { purpose } = input;
	if (purpose !== undefined && purpose !== 'signIn' && purpose !== 'link') {
		throw new TypeError(
			`${WHERE}: purpose must be 'signIn' or 'link' when given`,
		);
	}
	const device = deviceHint(context, options, WHERE);
	const redeemed = await redeemFlow(
		context,
		{
			callback: input.callback,
			flow: input.flow,
			current: input.current ?? null,
			purpose,
		},
		WHERE,
	);
	const { type, meta, values, provider: configured } = redeemed;
	const finish = finishers.get(type.name);
	if (finish === undefined) {
		throw new TypeError(
			`${WHERE}: the user type lost its social configuration`,
		);
	}

	if (meta.stepUp !== null && configured.supportsStepUp !== true) {
		throw unsupportedStepUp(meta, WHERE);
	}
	const identity = checkIdentity(
		await callProvider(
			() =>
				configured.exchange({
					callback: input.callback,
					...values,
					stepUp: meta.stepUp,
				}),
			meta.provider,
			WHERE,
			meta,
		),
		meta.provider,
		WHERE,
		meta,
	);
	const stepUp = stepUpOutcome(meta, identity, context.clock.now(), WHERE);
	const amr = federatedMethods(configured.federatedAmr, identity);
	const ending: Ending = {
		context,
		type,
		finish,
		device,
		returnTo: meta.returnTo,
		stepUp,
		amr,
		satisfied:
			configured.satisfiesSecondFactor === true && isMultiFactor({ amr }),
		where: WHERE,
	};
	return endFlow(ending, redeemed, identity);
}

/** A sign-in flow signs in; a link flow links the user it belongs to. */
function endFlow(ending: Ending, redeemed: Redeemed, identity: SocialIdentity) {
	const { userId, startedAt, meta } = redeemed;
	return userId === null
		? signInAccount(ending, meta.provider, identity)
		: completeLink(ending, { userId, startedAt }, meta.provider, identity);
}
