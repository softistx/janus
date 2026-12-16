import type { At } from '../at';
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import { deviceHint, reportNewDevice } from '../devices';
import { acceptAssertion } from '../passkeys/assert';
import { requirePasskeys } from '../passkeys/wiring';
import { openSession } from '../sessions';
import { AMR } from '../sessions/amr';
import { restartSignInCount } from '../sign-in-attempts';
import type { SecondFactorSignedIn, SecondFactorSignInOptions } from '../types';
import {
	guardOf,
	openChallenge,
	refuseCode,
	runGuard,
	secondFactorAmr,
	spendChallenge,
} from './redeem';

/**
 * Redeems `signIn`'s challenge with a passkey instead of a code.
 *
 * The challenge is counted and its user checked exactly as for `confirm` —
 * the same five attempts, whatever the method — and an assertion that does
 * not verify is refused as a code that does not match. The passkey's use is
 * recorded before the challenge is spent, as `confirm` writes the factor
 * first: an assertion replayed on the same counter finds it moved. The user
 * record is not written, so there is no version to race on; the spent
 * challenge is what lets only one call open a session.
 */
export async function confirmWithPasskey(
	context: Context,
	type: ResolvedType,
	given: {
		readonly challenge: string;
		readonly assertion: unknown;
		readonly options: SecondFactorSignInOptions<AnyUser> | undefined;
	},
	at: At,
): Promise<SecondFactorSignedIn<AnyUser, 'passkey'>> {
	const where = at('secondFactor.confirmPasskey');
	// Before any attempt is counted: a wiring mistake costs the user nothing.
	requirePasskeys(context, where);
	const guard = guardOf(given.options, where);
	const device = deviceHint(context, given.options, where);
	const opened = await openChallenge(context, type, given.challenge, where);
	const { record } = opened;

	const accepted = await acceptAssertion(
		context,
		record,
		{
			assertion: given.assertion,
			purpose: 'secondFactor',
			secret: opened.secret,
		},
		where,
	);
	if (!accepted) return refuseCode(context, type, opened, where);

	// The policy guard: the passkey's use is already recorded, nothing else is.
	await runGuard(context, guard, record);
	await spendChallenge(context, opened.secret, where);
	// The sign-in is complete: the password's count starts again.
	await restartSignInCount(context, type, record, where);
	const signedIn = await openSession(
		context,
		type,
		record,
		device,
		false,
		secondFactorAmr(opened, AMR.passkeySecondFactor),
	);
	await reportNewDevice(context, signedIn);
	return { ...signedIn, method: 'passkey' };
}
