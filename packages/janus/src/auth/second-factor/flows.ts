import type { At } from '../at';
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import type { DeviceHint } from '../devices';
import type { UserRecord } from '../port/types';
import { openSession } from '../sessions';
import type { PasskeySignInApi, SecondFactorApi, SignInResult } from '../types';
import { challengeFlows } from './challenge';
import { recoveryCodesLeftOf } from './codes-left';
import { isActive } from './factor';
import { lifecycleFlows } from './lifecycle';
import { confirmWithPasskey } from './passkey-confirm';
import { passkeyOptionsOf } from './passkey-options';
import { recoverWithCode } from './recovery';
import { resealSecrets } from './reseal';

/**
 * The second factor of one user type: the flows its API answers, and what
 * `signIn` needs — whether to ask for a code, and the challenge to answer.
 */
export function secondFactorFlows(
	context: Context,
	type: ResolvedType,
	at: At,
) {
	const challenges = challengeFlows(context, type, at);
	const api: (SecondFactorApi<AnyUser> &
		PasskeySignInApi<AnyUser>)['secondFactor'] = {
		...lifecycleFlows(context, type, at),
		confirm: challenges.confirm,
		confirmPasskey: (challenge, assertion, options) =>
			confirmWithPasskey(context, type, { challenge, assertion, options }, at),
		passkeyOptions: (challenge) =>
			passkeyOptionsOf(context, type, challenge, at),
		recover: (challenge, code, options) =>
			recoverWithCode(context, type, { challenge, code, options }, at),
		reseal: (input) =>
			resealSecrets(context, type, input, at('secondFactor.reseal')),
		recoveryCodesLeft: (user) =>
			recoveryCodesLeftOf(
				context,
				type,
				user,
				at('secondFactor.recoveryCodesLeft'),
			),
	};

	return {
		api,
		/**
		 * What a sign-in answers once the user proved who they are — by
		 * password or by an e-mail code: a session, or a challenge when their
		 * second factor is active. The first factor alone opens nothing then,
		 * and the device is not carried: its confirmation is given it again.
		 */
		finish: (
			record: UserRecord,
			where: string,
			device: DeviceHint,
			amr: readonly string[] = [],
			options?: {
				readonly satisfied?: boolean;
				readonly authenticatedAt?: Date;
			},
		): Promise<SignInResult<AnyUser>> =>
			isActive(record.secondFactor) && options?.satisfied !== true
				? challenges.issue(record, where, amr)
				: openSession(
						context,
						type,
						record,
						device,
						false,
						amr,
						options?.authenticatedAt,
					),
	};
}
