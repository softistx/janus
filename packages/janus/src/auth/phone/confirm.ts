/**
 * Confirming a code sent to a phone: the attempt counted, the code compared,
 * the challenge spent, then the number proved — and, for a number that signs
 * up, its user created — and the sign-in finished as a password's would.
 */

import {
	StoreConflict,
	TokenError,
	UserInactiveError,
} from '../../errors/janus-error';
import type { At } from '../at';
import { isPhoneAddress, normalizePhone, type ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	findRecord,
	holderOfPhone,
	phoneOf,
} from '../context';
import { type DeviceHint, deviceHint, reportNewDevice } from '../devices';
import { type Finish, spendTheOthers } from '../email-sign-in';
import { proveFirstPhone } from '../first-proof';
import {
	burnOneTime,
	CODE_ATTEMPTS,
	codeInvalid,
	codeMatches,
	countCodeAttempt,
	spendOneTime,
	unknownChallenge,
} from '../one-time';
import { unlessLoginTaken } from '../outage';
import type { TokenRecord, UserRecord } from '../port/types';
import { AMR } from '../sessions/amr';
import type { SignInOptions, SignInResult } from '../types';
import { insert } from '../users/insert';
import { detachUnprovedPhone, emailAnchors } from './channels';
import { phoneOfType, signUpHolder } from './request';

/** Redeems a challenge's code, proves the phone, and finishes the sign-in. */
export async function confirmPhoneCode(
	context: Context,
	type: ResolvedType,
	finish: Finish,
	given: {
		readonly challenge: string;
		readonly code: string;
		readonly options: SignInOptions | undefined;
	},
	at: At,
): Promise<SignInResult<AnyUser>> {
	const where = at('phoneCode.confirm');
	const settings = phoneOfType(type, where);
	const device = deviceHint(context, given.options, where);
	const secret = String(given.challenge);
	const { token, attemptsLeft } = await countCodeAttempt(
		context,
		secret,
		'signInCode',
		where,
		type.name,
	);

	// An e-mailed code's challenge is none of this flow's; a user gone since,
	// or of another type, is as good as no challenge. The attempt is gone
	// all the same, and the last one spends it.
	if (!isPhoneAddress(token.address)) {
		throw await unknownChallenge(context, token, secret, where);
	}
	const user = await findRecord(context, token.userId, type.name);
	const signsUp =
		user === null &&
		settings.signUp &&
		token.userId === signUpHolder(context, type, token.address);
	if (user === null && !signsUp) {
		throw await unknownChallenge(context, token, secret, where);
	}

	if (!codeMatches(token, secret, String(given.code))) {
		if (token.attempts === CODE_ATTEMPTS) {
			await burnOneTime(context, secret, 'signInCode');
		}
		throw codeInvalid(where, user?.id ?? '', type.name, attemptsLeft);
	}

	await spendOneTime(context, secret, 'signInCode', where, 'challenge');
	const ending = { token, where, device };
	if (user !== null) {
		return finishPhoneSignIn(context, type, finish, { ...ending, user });
	}
	const signedUp = await signUp(context, type, token.address, where);
	if (!signedUp.created) {
		return finishPhoneSignIn(context, type, finish, {
			...ending,
			user: signedUp.record,
		});
	}
	// Created with the number proved: nothing to drop, nobody to sign out. The
	// other sign-up codes of the number are under `token.userId`.
	await spendTheOthers(context, token.userId, 'signInCode');
	const result = await finish(signedUp.record, where, device, AMR.oneTimeCode);
	await reportNewDevice(context, result);
	return result;
}

/**
 * Creates the user of a number that signs up, from `{ [field]: phone }` and
 * with the number proved — or, when somebody took the number meanwhile,
 * answers them: the code proves the number they hold.
 */
async function signUp(
	context: Context,
	type: ResolvedType,
	phone: string,
	where: string,
): Promise<{ readonly record: UserRecord; readonly created: boolean }> {
	const field = type.phone?.field ?? '';
	const written = await unlessLoginTaken(
		insert(context, type, { [field]: phone }, where, undefined, {
			phoneVerified: true,
		}),
	);
	if (!(written instanceof StoreConflict)) {
		return { record: written, created: true };
	}
	const winner = await holderOfPhone(context, type, phone);
	if (winner === null) throw written;
	return { record: winner, created: false };
}

/**
 * Ends a sign-in by phone whose code is spent: refuses a number changed since
 * it was sent and an inactive user, proves the number the first time, and
 * finishes as a password would, reporting a new device.
 */
async function finishPhoneSignIn(
	context: Context,
	type: ResolvedType,
	finish: Finish,
	signIn: {
		readonly user: UserRecord;
		readonly token: TokenRecord;
		readonly where: string;
		readonly device: DeviceHint;
	},
): Promise<SignInResult<AnyUser>> {
	const { user, token, where, device } = signIn;
	const held = phoneOf(type, user.fields);
	if (held === null || normalizePhone(held) !== token.address) {
		throw new TokenError(
			'TOKEN_STALE',
			`${where}: the code was sent to a phone number the user no longer has`,
			{ operation: where, userId: user.id, userType: type.name },
		);
	}
	if (!user.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: user.id,
			userType: type.name,
		});
	}
	if (user.phoneVerifiedAt === undefined && emailAnchors(type, user)) {
		await detachUnprovedPhone(context, type, user, where);
	}
	const proved =
		user.phoneVerifiedAt !== undefined
			? user
			: await proveFirstPhone(context, type, user, where);
	await spendTheOthers(context, user.id, 'signInCode');
	// A sign-up whose number was taken meanwhile: its other codes are under
	// the sign-up key, not under the user.
	if (token.userId !== user.id) {
		await spendTheOthers(context, token.userId, 'signInCode');
	}
	const result = await finish(proved, where, device, AMR.oneTimeCode);
	await reportNewDevice(context, result);
	return result;
}
