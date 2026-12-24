/**
 * Signing up by an e-mailed code or link (`signInCode.signUp`,
 * `magicLink.signUp`): the request writes no user — its token is held under a
 * keyed hash of the type and the address (`email-sign-up-tokens.ts`,
 * `emailSignUpHolder`) — and the first confirmation creates one, with the
 * e-mail proved, since the code or link reached its inbox. An address somebody
 * took meanwhile signs that holder in instead, under the rules of any sign-in
 * by e-mail: inactive refused, a first proof, the second factor.
 */

import { StoreConflict, UserInvalidError } from '../errors/janus-error';
import { normalizeEmail, type ResolvedType } from './config';
import { type AnyUser, type Context, holderOfEmail } from './context';
import { type DeviceHint, reportNewDevice } from './devices';
import { keepsAddress } from './email-address';
import {
	type EmailKind,
	type Finish,
	finishEmailSignIn,
	withCreated,
} from './email-sign-in';
import { emailSignUpHolder, spendSignUpTokens } from './email-sign-up-tokens';
import { unknownOneTime } from './one-time';
import { unlessLoginTaken } from './outage';
import type { JsonObject, TokenRecord, UserRecord } from './port/types';
import { AMR } from './sessions/amr';
import type { SignInResult } from './types';
import { insert } from './users/insert';

/** Whether `token` was issued to sign its address up, on a type that still does. */
export function isSignUpToken(
	context: Context,
	type: ResolvedType,
	kind: EmailKind,
	token: TokenRecord,
): boolean {
	return (
		type.emailSignUp[kind] !== null &&
		token.userId === emailSignUpHolder(context, type, token.address)
	);
}

/** A redeemed sign-up code or link, its token spent. */
interface SignUp {
	readonly kind: EmailKind;
	readonly token: TokenRecord;
	readonly where: string;
	readonly device: DeviceHint;
}

/**
 * Ends the confirmation of a sign-up token: creates the address's user and
 * opens their session, or signs in whoever holds the address by now.
 */
export async function finishEmailSignUp(
	context: Context,
	type: ResolvedType,
	finish: Finish,
	signUp: SignUp,
): Promise<SignInResult<AnyUser> & { readonly created?: boolean }> {
	const { kind, token, where, device } = signUp;
	const { record, created } = await userOfAddress(context, type, signUp);
	if (!created) {
		const result = await finishEmailSignIn(context, type, finish, {
			user: record,
			token,
			where,
			noun: kind === 'signInCode' ? 'code' : 'token',
			device,
			amr: AMR.oneTimeCode,
		});
		return withCreated(type, kind, result, false);
	}
	// Created with the e-mail proved: nothing to drop, nobody to sign out, and
	// nothing sent to the address before now may sign it in again.
	await spendSignUpTokens(context, type, token.address);
	const result = await finish(record, where, device, AMR.oneTimeCode);
	await reportNewDevice(context, result);
	return withCreated(type, kind, result, true);
}

/**
 * The holder of the token's address, or the user just created for it from
 * `{ [email]: address }`, e-mail proved, in one write. The unique login makes
 * two confirmations at once create one user: the other one reads it.
 */
async function userOfAddress(
	context: Context,
	type: ResolvedType,
	signUp: SignUp,
): Promise<{ readonly record: UserRecord; readonly created: boolean }> {
	const { address } = signUp.token;
	const holder = await holderOfEmail(context, type, address);
	if (holder !== null) return { record: holder, created: false };
	await refuseUnlessAllowed(type, signUp);

	const { where } = signUp;
	const written = await unlessLoginTaken(
		insert(
			context,
			type,
			{ [type.email]: address },
			where,
			(fields) => requireAddress(type, fields, address, where),
			{ emailVerified: true },
		),
	);
	if (!(written instanceof StoreConflict)) {
		return { record: written, created: true };
	}
	const winner = await holderOfEmail(context, type, address);
	if (winner === null) throw written;
	return { record: winner, created: false };
}

/** Asks the application's `signUp`: only `true` creates. */
async function refuseUnlessAllowed(
	type: ResolvedType,
	{ kind, token, where }: SignUp,
): Promise<void> {
	const allowed = await type.emailSignUp[kind]?.({
		email: normalizeEmail(token.address),
		userType: type.name,
	});
	if (allowed !== true) {
		throw unknownOneTime(where, kind === 'signInCode' ? 'challenge' : 'token');
	}
}

/**
 * The user written must hold the address that was proved: a schema that drops
 * or rewrites it would mark another one verified.
 */
function requireAddress(
	type: ResolvedType,
	fields: JsonObject,
	address: string,
	where: string,
): void {
	if (keepsAddress(type, fields, address)) return;
	const path = [type.email];
	throw new UserInvalidError(
		`${where}: the fields do not match the ${type.name} schema (1 issue, at ${type.email})`,
		{
			issues: [{ path, message: 'does not keep the address signing up' }],
			userType: type.name,
		},
	);
}
