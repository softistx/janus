import type { ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	getRecord,
	idOf,
	toUser,
	writeUser,
} from '../context';
import { emit } from '../events';
import { codeInvalid } from '../one-time';
import type { RecoveryCodesIssued, UserRef, WriteOptions } from '../types';
import { acceptCode, isActive, requireSettings } from './factor';
import { hashRecoveryCode, mintRecoveryCodes } from './recovery-codes';
import { refusal } from './refusal';

/**
 * Confirms a waiting factor with its first code: from then on, it is asked
 * for. Its recovery codes are written in the same write, and answered once.
 */
export async function activateFactor(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	code: string,
	options: WriteOptions | undefined,
	where: string,
): Promise<RecoveryCodesIssued<AnyUser>> {
	const configured = requireSettings(
		context,
		where,
		'a second factor is being activated',
	);
	const recoveryCodes = mintRecoveryCodes();

	// Before the write, so an outage here loses no recovery codes and sends no
	// event, and only for a factor that is waiting: no legitimate passkey can
	// exist before a TOTP is active (a registration needs an active factor), so
	// whatever a failed removal (a first proof, a disable) left is not the
	// owner's (not with `passkeys.firstFactor`, where a passkey needs no
	// TOTP). An active factor, or a user of another type, is refused by the
	// write below and loses nothing.
	if (
		context.config.passkeys !== null &&
		!context.config.passkeys.firstFactor
	) {
		const current = await getRecord(context, idOf(user), type.name, where);
		const waiting =
			current.secondFactor !== null && !isActive(current.secondFactor);
		if (waiting) await context.store.passkeys?.deleteUserPasskeys(current.id);
	}

	const written = await writeUser(
		context,
		user,
		type,
		options,
		where,
		(record, now) => {
			const factor = record.secondFactor;
			if (factor === null) {
				throw refusal(
					type,
					'SECOND_FACTOR_NOT_ENROLLED',
					'the user has no second factor waiting — call enroll first',
					where,
					record,
				);
			}
			if (isActive(factor)) {
				throw refusal(
					type,
					'SECOND_FACTOR_ACTIVE',
					"the user's second factor is already active",
					where,
					record,
				);
			}
			const accepted = acceptCode(
				configured,
				record,
				factor,
				String(code),
				now,
				where,
			);
			if (accepted === null) throw codeInvalid(where, record.id, type.name);
			return {
				secondFactor: {
					...accepted,
					confirmedAt: now,
					recoveryCodes: recoveryCodes.map((one) =>
						hashRecoveryCode(configured.sealer, record.id, one),
					),
				},
			};
		},
	);
	// After the write, the flow's last step: the factor is asked for from now.
	await emit(context, 'user.secondFactorEnabled', written, written.updatedAt);
	return { user: toUser(written), recoveryCodes };
}
