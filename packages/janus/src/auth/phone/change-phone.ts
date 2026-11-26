/**
 * Proving a phone number from the account: a code sent to the NEW number,
 * typed on the user's own session. The write is the proof — nothing the
 * account holds is dropped, since its own holder, signed in, proved it.
 */

import { UserInactiveError } from '../../errors/janus-error';
import type { At } from '../at';
import { isPhoneAddress, normalizePhone, type ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	getRecord,
	idOf,
	phoneOf,
	toUser,
	writeUser,
} from '../context';
import { emit } from '../events';
import { countCodeByPhone, countMailByUser } from '../mail-requests';
import {
	burnOneTime,
	CODE_ATTEMPTS,
	codeInvalid,
	codeMatches,
	countCodeAttempt,
	spendOneTime,
	unknownChallenge,
} from '../one-time';
import { openStepUp } from '../step-up/open';
import type { ChangePhoneApi, UserRef } from '../types';
import { fieldsPatch, phoneChanged } from '../users/fields-patch';
import {
	CHANGE_PHONE_SCOPE,
	issueChangePhoneCode,
	newPhoneOf,
} from './change-phone-token';
import { phoneOfType } from './request';

/** `changePhone` of one user type: `request` to the new number, then `confirm`. */
export function changePhoneFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): ChangePhoneApi<AnyUser>['changePhone'] {
	return {
		request: (user, phone) =>
			requestChange(
				context,
				type,
				user,
				String(phone),
				at('changePhone.request'),
			),
		confirm: (request, challenge, code) =>
			confirmChange(
				context,
				type,
				{ request, challenge: String(challenge), code: String(code) },
				at('changePhone.confirm'),
			),
	};
}

async function requestChange(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	phone: string,
	where: string,
) {
	const settings = phoneOfType(type, where);
	const record = await getRecord(context, idOf(user), type.name, where);
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
		});
	}
	const e164 = await newPhoneOf(type, record, phone, settings.field, where);
	// The user first — an account past its own count spends no number's — then
	// the number, in the bucket `phoneCode.request` counts in, before anything
	// is issued.
	await countMailByUser(context, type, 'changePhone', record.id, where);
	await countCodeByPhone(context, type, e164, where);
	const { secret, code, expiresAt } = await issueChangePhoneCode(
		context,
		record,
		e164,
	);
	return {
		code,
		challenge: secret,
		phone: e164,
		expiresAt,
		user: toUser(context, record),
	};
}

/**
 * Counts the attempt first, then reads the session and the user, compares the
 * code, spends the challenge and writes the number proved.
 */
async function confirmChange(
	context: Context,
	type: ResolvedType,
	given: {
		readonly request: Parameters<typeof openStepUp>[2];
		readonly challenge: string;
		readonly code: string;
	},
	where: string,
): Promise<AnyUser> {
	const { challenge: secret, code } = given;
	const { token, attemptsLeft } = await countCodeAttempt(
		context,
		secret,
		'stepUp',
		where,
		type.name,
	);
	// An e-mailed, an app's or a passkey's step-up is none of this flow's.
	if (!isPhoneAddress(token.address)) {
		throw await unknownChallenge(context, token, secret, where);
	}
	const { user } = await openStepUp(
		context,
		type,
		given.request,
		token,
		secret,
		where,
	);
	if (!codeMatches(token, secret, code, CHANGE_PHONE_SCOPE)) {
		if (token.attempts === CODE_ATTEMPTS) {
			await burnOneTime(context, secret, 'stepUp');
		}
		throw codeInvalid(where, user.id, type.name, attemptsLeft);
	}
	await spendOneTime(context, secret, 'stepUp', where, 'challenge');

	const seen: { replaced: typeof user | null } = { replaced: null };
	const written = await writeUser(
		context,
		user.id,
		type,
		undefined,
		where,
		async (record, now) => {
			// Checked again on the record written.
			if (!record.active) {
				throw new UserInactiveError(`${where}: the user is inactive`, {
					userId: record.id,
					userType: type.name,
				});
			}
			seen.replaced = record;
			const field = phoneOfType(type, where).field;
			const held = phoneOf(type, record.fields);
			const same = held !== null && normalizePhone(held) === token.address;
			// A proved number stays as it is: nothing to write.
			if (same && record.phoneVerifiedAt !== undefined) return null;
			// A set but unproved number only gets the stamp.
			if (same) return { phoneVerifiedAt: now };
			const patch = await fieldsPatch(
				type,
				record,
				{ [field]: token.address },
				where,
			);
			return { ...patch, phoneVerifiedAt: now };
		},
	);
	const { replaced } = seen;
	if (
		replaced !== null &&
		phoneChanged(type, replaced.fields, written.fields)
	) {
		// A sign-in code was sent to the number left: spent, so a move back to
		// it cannot revive one, as `update` does.
		try {
			await context.store.tokens.spendUserTokens(
				written.id,
				'signInCode',
				context.clock.now(),
			);
		} finally {
			await emit(context, 'user.phoneChanged', written, written.updatedAt, {
				formerPhone: phoneOf(type, replaced.fields),
			});
		}
	}
	return toUser(context, written);
}
