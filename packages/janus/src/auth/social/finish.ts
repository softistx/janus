/** Ending a social sign-in as every sign-in ends, and the shape of what it answers. */

import { UserInactiveError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import type { Context, toUser } from '../context';
import { type DeviceHint, reportNewDevice } from '../devices';
import type { Finish } from '../email-sign-in';
import type { UserRecord } from '../port/types';
import type { SignInResult, SocialStepUpProof } from '../types';

/** What the sign-in paths hand `finishSocial`: the type's finish, and the call's details. */
export interface Ending {
	readonly context: Context;
	readonly type: ResolvedType;
	readonly finish: Finish;
	readonly device: DeviceHint;
	readonly returnTo: string | null;
	/** What the flow's step-up request proved, or `null` for a plain flow. */
	readonly stepUp: SocialStepUpProof | null;
	/** The session's methods: `fed`, plus what the provider's `federatedAmr` granted. */
	readonly amr: readonly string[];
	/**
	 * Whether the provider's proof stands for the second factor: it set
	 * `satisfiesSecondFactor` and the session's `amr` is multi-factor.
	 */
	readonly satisfied: boolean;
	readonly where: string;
}

/**
 * What a refusal after the flow was authenticated carries: the `returnTo` the
 * flow was started with, and that the flow is spent.
 */
export function afterFlow(ending: Pick<Ending, 'returnTo'>, provider?: string) {
	return {
		...(provider === undefined ? {} : { provider }),
		returnTo: ending.returnTo,
		flowSpent: true,
	};
}

/**
 * Refuses an inactive user, then finishes: a session, or a second-factor
 * challenge when their factor is active — the provider's proof is a first
 * factor, as a password is. A new device is reported once the session opened.
 */
export async function finishSocial(
	ending: Ending,
	record: UserRecord,
	outcome: {
		readonly provider: string;
		readonly created: boolean;
		readonly linked: boolean;
		/** Whether an unverified holder of the e-mail was taken over. */
		readonly replaced: boolean;
	},
) {
	const { context, type, finish, device, returnTo, stepUp, amr, where } =
		ending;
	const { satisfied } = ending;
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
			...afterFlow(ending),
		});
	}
	const result: SignInResult<ReturnType<typeof toUser>> = await finish(
		record,
		where,
		device,
		amr,
		{ satisfied },
	);
	await reportNewDevice(context, result);
	return result.status === 'signedIn'
		? { ...result, ...outcome, returnTo, stepUp }
		: { ...result, provider: outcome.provider, returnTo, stepUp };
}
