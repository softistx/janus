import type { ResolvedType } from '../config';
import { type AnyUser, type Context, toUser, writeUser } from '../context';
import { codeInvalid } from '../one-time';
import type { SpentRecoveryCode, UserRef, WriteOptions } from '../types';
import { countAppCodeAttempt } from './app-code-attempts';
import { isActive, requireSettings } from './factor';
import { findRecoveryCode } from './recovery-codes';
import { refusal } from './refusal';

/**
 * Spends one of a user's recovery codes outside a sign-in — to turn the
 * factor off from a session that already stands. No challenge, no session,
 * no event: it is not a sign-in.
 *
 * The attempts are counted first, in the count `regenerateRecoveryCodes`
 * and a step-up confirmed with the app share: five per user per window. A
 * code that matches is removed in one write under the version read, as
 * `recover` removes it.
 */
export async function spendRecoveryCode(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	code: string,
	options: WriteOptions | undefined,
	where: string,
): Promise<SpentRecoveryCode<AnyUser>> {
	const configured = requireSettings(
		context,
		where,
		'a recovery code is being spent',
	);
	let left = 0;
	const written = await writeUser(
		context,
		user,
		type,
		options,
		where,
		async (record) => {
			const factor = record.secondFactor;
			if (!isActive(factor)) {
				throw refusal(
					type,
					'SECOND_FACTOR_NOT_ENROLLED',
					'the user has no active second factor — recovery codes come with one',
					where,
					record,
				);
			}
			const attemptsLeft = await countAppCodeAttempt(
				context,
				configured.sealer,
				record,
				where,
			);
			const found = findRecoveryCode(
				configured.sealer,
				record.id,
				factor.recoveryCodes,
				String(code),
				where,
			);
			if (found === -1) {
				throw codeInvalid(where, record.id, type.name, attemptsLeft);
			}
			const recoveryCodes = factor.recoveryCodes.filter(
				(_, index) => index !== found,
			);
			left = recoveryCodes.length;
			return { secondFactor: { ...factor, recoveryCodes } };
		},
	);
	return { user: toUser(context, written), recoveryCodesLeft: left };
}
