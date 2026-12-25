/** Ending a social sign-in as every sign-in ends, and the shape of what it answers. */

import { UserInactiveError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import type { Context, toUser } from '../context';
import { type DeviceHint, reportNewDevice } from '../devices';
import type { Finish } from '../email-sign-in';
import type { UserRecord } from '../port/types';
import type {
	SignInResult,
	SocialProfileClaims,
	SocialStepUpProof,
} from '../types';
import { requireStillLinked } from './still-linked';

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
	 * Whether the provider's proof could stand for the second factor: it set
	 * `satisfiesSecondFactor` and the session's `amr` is multi-factor. It
	 * counts only when the sign-in goes through a link that already existed
	 * (`outcome.existing`): the first link by e-mail is always challenged.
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
 * factor, as a password is, unless the provider opted in to
 * `satisfiesSecondFactor` and the sign-in goes through an existing link. The
 * link is then read again (`./still-linked`), and a new device is reported
 * only for a sign-in that passed.
 */
export async function finishSocial(
	ending: Ending,
	record: UserRecord,
	outcome: {
		readonly provider: string;
		/** The provider account the sign-in's link is for. */
		readonly accountId: string;
		readonly created: boolean;
		readonly linked: boolean;
		/** Whether an unverified holder of the e-mail was taken over. */
		readonly replaced: boolean;
		/** What the provider reported about the person, checked. */
		readonly profile: SocialProfileClaims;
		/** The sign-in went through a link that already existed, not a first link. */
		readonly existing?: boolean;
	},
) {
	const { context, type, finish, device, returnTo, stepUp, amr, where } =
		ending;
	const { existing, accountId, ...reported } = outcome;
	const satisfied = ending.satisfied && existing === true;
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
	await requireStillLinked(
		ending,
		{ provider: reported.provider, accountId, userId: record.id },
		result,
	);
	await reportNewDevice(context, result);
	return result.status === 'signedIn'
		? { ...result, ...reported, returnTo, stepUp }
		: { ...result, provider: reported.provider, returnTo, stepUp };
}
