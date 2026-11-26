/** The last steps of `passkeys.register`: the insert, and the two checks a race can break. */

import {
	EmailUnverifiedError,
	PasskeyError,
	PasskeyLimitError,
	PhoneChangeNeedsProofError,
	SecondFactorError,
} from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type Context, emailOf, getRecord, phoneOf } from '../context';
import type { PasskeyRecord, UserRecord } from '../port/types';
import { isActive } from '../second-factor/factor';
import type { PasskeyRegistration } from './verifier';
import { requirePasskeys } from './wiring';

export function limitReached(
	maxPerUser: number,
	userId: string,
	where: string,
): PasskeyLimitError {
	return new PasskeyLimitError(
		`${where}: the user already holds ${maxPerUser} passkeys — remove one first`,
		{ userId, maxActive: maxPerUser },
	);
}

/**
 * Stores the verified passkey and answers the record held. Refuses, with
 * nothing kept, when:
 *
 * - the credential id is already held (`PASSKEY_TAKEN`);
 * - the TOTP was disabled meanwhile — its disable may have listed the
 *   passkeys before this one was inserted, and a passkey never stands without
 *   an active TOTP (`SECOND_FACTOR_NOT_ENROLLED`);
 * - the e-mail stopped being proved meanwhile, or is no longer the one the
 *   call checked (`EMAIL_UNVERIFIED`): the first proof would drop the passkey,
 *   so none is kept beside an unproved address, and one registered before a
 *   proof of another address (the e-mail moved and proved between the check
 *   and the insert) is not kept either. Fail closed: a `changeEmail.confirm`
 *   landing in that instant withdraws a legitimate passkey, and the user
 *   registers again;
 * - a parallel registration took the user past `maxPerUser` — the count is
 *   read again after the insert, and **both** racers may then withdraw
 *   (`PASSKEY_LIMIT`): fail closed, the user registers again.
 */
export async function commitPasskey(
	context: Context,
	type: ResolvedType,
	input: {
		readonly user: UserRecord;
		readonly verified: PasskeyRegistration;
		readonly name: string;
		readonly now: Date;
	},
	where: string,
) {
	const { store } = requirePasskeys(context, where);
	const { user, verified, name, now } = input;
	const refusal = { userId: user.id, userType: type.name };
	const record: PasskeyRecord = {
		credentialId: verified.credentialId,
		userId: user.id,
		publicKey: verified.publicKey,
		counter: verified.counter,
		transports: verified.transports,
		aaguid: verified.aaguid,
		backupEligible: verified.backupEligible,
		backedUp: verified.backedUp,
		name,
		createdAt: now,
		lastUsedAt: null,
	};
	const held = await store.insertPasskey(record);
	// The store answers the holder of the credential id: this write, or
	// whoever got there first — the same user included, since one
	// authenticator registers once.
	if (
		held.userId !== user.id ||
		held.createdAt.getTime() !== now.getTime() ||
		held.publicKey !== record.publicKey
	) {
		throw new PasskeyError(
			'PASSKEY_TAKEN',
			`${where}: this credential is already registered`,
			refusal,
		);
	}

	await assertStillHeld(context, type, user, held.credentialId, where);
	return held;
}

/**
 * The checks after the insert, in order; each failure deletes the passkey just
 * inserted and throws, so nothing is kept.
 */
async function assertStillHeld(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	credentialId: string,
	where: string,
): Promise<void> {
	const { settings, store } = requirePasskeys(context, where);
	const refusal = { userId: user.id, userType: type.name };
	const after = await getRecord(context, user.id, type.name, where);
	if (!settings.firstFactor && !isActive(after.secondFactor)) {
		await store.deletePasskey(user.id, credentialId);
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the TOTP was disabled while the passkey was registered — nothing was kept`,
			refusal,
		);
	}

	if (
		phoneOf(type, after.fields) !== null &&
		after.phoneVerifiedAt === undefined
	) {
		await store.deletePasskey(user.id, credentialId);
		throw new PhoneChangeNeedsProofError(
			`${where}: the phone number stopped being verified while the passkey was registered — nothing was kept; prove it with changePhone, then register again`,
			refusal,
		);
	}

	if (emailOf(type, after.fields) !== null && after.emailVerifiedAt === null) {
		await store.deletePasskey(user.id, credentialId);
		throw new EmailUnverifiedError(
			`${where}: the e-mail stopped being verified while the passkey was registered — nothing was kept; prove it with changePhone, then register again`,
			refusal,
		);
	}

	// The e-mail `assertCanHold` saw proved is not the one proved now: it was
	// moved and proved again between the check and the insert, and that proof
	// wiped the factors before this passkey existed.
	if (
		emailOf(type, after.fields) !== emailOf(type, user.fields) ||
		after.emailVerifiedAt?.getTime() !== user.emailVerifiedAt?.getTime()
	) {
		await store.deletePasskey(user.id, credentialId);
		throw new EmailUnverifiedError(
			`${where}: the e-mail changed or was proved again while the passkey was registered — nothing was kept`,
			refusal,
		);
	}

	if ((await store.listUserPasskeys(user.id)).length > settings.maxPerUser) {
		await store.deletePasskey(user.id, credentialId);
		throw limitReached(settings.maxPerUser, user.id, where);
	}
}
