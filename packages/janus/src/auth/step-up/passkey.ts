/**
 * A step-up confirmed by a passkey: issued with the options the browser
 * needs, confirmed with its assertion. The WebAuthn challenge is derived from
 * the token's secret, so the token is the app's kind — no code hash — and
 * stores nothing more.
 */

import { SecondFactorError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type AnyUser, type Context, toUser } from '../context';
import {
	burnOneTime,
	codeInvalid,
	issueOneTime,
	unknownChallenge,
} from '../one-time';
import { acceptAssertion } from '../passkeys/assert';
import { assertionOptions } from '../passkeys/assertion-options';
import { requirePasskeys } from '../passkeys/wiring';
import type { UserRecord } from '../port/types';
import { isActive } from '../second-factor/factor';
import type { StepUpByPasskey } from '../types';
import type { CountedStepUp } from './codes';
import { spendStepUp } from './spend';

/**
 * The mark a passkey step-up's token carries in `address` (nothing is sent,
 * so there is no address): it tells the token from the app's, which has
 * none, so neither kind confirms the other.
 *
 * `TokenRecord.address` carries this mark only for a passkey step-up's token:
 * no e-mail address can equal it (an address holds an `@`), so a token sent
 * to a real address is never taken for a passkey's.
 */
export const PASSKEY_MARK = 'passkey';

/** A challenge the user's passkey answers. */
export async function byPasskey(
	context: Context,
	type: ResolvedType,
	record: UserRecord,
	where: string,
): Promise<StepUpByPasskey<AnyUser>> {
	const { settings } = requirePasskeys(context, where);
	// With `firstFactor`, a passkey stands without a TOTP: it is then the
	// user's only factor, and the assertion must carry user verification.
	if (!settings.firstFactor && !isActive(record.secondFactor)) {
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the user has no active second factor — a passkey is only registered beside one (or turn on passkeys.firstFactor)`,
			{ operation: where, userId: record.id, userType: type.name },
		);
	}
	const { secret, expiresAt } = await issueOneTime(context, {
		kind: 'stepUp',
		userId: record.id,
		address: PASSKEY_MARK,
		ttlMs: context.config.tokenTtlMs.stepUp,
	});
	const options = await assertionOptions(
		context,
		record.id,
		'stepUp',
		secret,
		where,
		!isActive(record.secondFactor),
	);
	if (options === null) {
		// Nothing was shown: the token is spent so it cannot linger.
		await burnOneTime(context, secret, 'stepUp');
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the user holds no passkey — register one, or request the step-up without via`,
			{ operation: where, userId: record.id, userType: type.name },
		);
	}
	return {
		via: 'passkey',
		challenge: secret,
		options,
		expiresAt,
		user: toUser(context, record),
	};
}

/**
 * Checks the assertion. The challenge's attempts are the only ones counted
 * (an assertion is not guessable, so the per-user window of the app's codes
 * does not apply). Refused when the user's second factor was removed since —
 * their passkeys went with it.
 */
export async function checkPasskey(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	counted: CountedStepUp,
	assertion: unknown,
	where: string,
): Promise<void> {
	const { token, secret, attemptsLeft } = counted;
	// A challenge issued for the app's code or an e-mail is not a passkey's.
	if (token.address !== PASSKEY_MARK) {
		throw await unknownChallenge(context, token, secret, where);
	}
	const { settings } = requirePasskeys(context, where);
	if (!settings.firstFactor && !isActive(user.secondFactor)) {
		await spendStepUp(context, secret, where);
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the user no longer has a second factor — request a step-up again`,
			{ operation: where, userId: user.id, userType: type.name },
		);
	}
	const accepted = await acceptAssertion(
		context,
		user,
		{
			assertion,
			purpose: 'stepUp',
			secret,
			// A passkey with no TOTP beside it is the whole proof.
			requireUserVerified: !isActive(user.secondFactor),
		},
		where,
	);
	if (!accepted) {
		if (attemptsLeft === 0) await burnOneTime(context, secret, 'stepUp');
		throw codeInvalid(where, user.id, type.name, attemptsLeft);
	}
	await spendStepUp(context, secret, where);
}
