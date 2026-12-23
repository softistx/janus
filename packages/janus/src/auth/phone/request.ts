/**
 * Asking for a code sent to a phone: the number checked and put in E.164,
 * counted, the challenge minted — before anybody is looked up — then the
 * holder looked up and the code issued under it, once.
 *
 * The code shares the e-mailed code's token kind (`signInCode`): its
 * `address` is the number, which is how each confirmation knows its own
 * (`isPhoneAddress`), and spending a user's other `signInCode` tokens reaches
 * the codes of both channels — so `signInCode.live` governs both: one code
 * live per user under `'latest'`, every one under `'all'`.
 */

import { UserInvalidError } from '../../errors/janus-error';
import { NOT_E164, normalizePhone, type ResolvedType } from '../config';
import { type AnyUser, type Context, holderOfPhone, toUser } from '../context';
import { counterKey, keyed } from '../counter-key';
import { keepOnlyLatest } from '../email-sign-in';
import { countCodeByPhone } from '../mail-requests';
import { issueCode } from '../one-time';
import { sendOnce } from '../prepared';
import { mintSecret } from '../secrets';
import type { IssuedPhoneCode, PreparedPhoneCode } from '../types';

/** What the sign-up key is derived for. Renamed, every sign-up code in flight would stop working. */
const SIGN_UP = 'janus/phone/sign-up/v1';

/** The phone settings of a type that has them; the runtime's net for a JavaScript caller. */
export function phoneOfType(
	type: ResolvedType,
	where: string,
): NonNullable<ResolvedType['phone']> {
	if (type.phone === null) {
		throw new TypeError(
			`${where}: the user type "${type.name}" has no phone — configure phone on it`,
		);
	}
	return type.phone;
}

/**
 * Who a sign-up code is issued to before its user exists: a keyed hash of
 * the type and the number — the same for every request, so a new one spends
 * the one before, and never a user id, so no other flow finds a user by it.
 */
export function signUpHolder(
	context: Context,
	type: ResolvedType,
	phone: string,
): string {
	return keyed(counterKey(context, SIGN_UP), [type.name, phone]);
}

/**
 * Checks and counts a code asked for `phone` — before it is looked up — mints
 * its challenge, and answers the `send` that issues it, once.
 */
export async function preparePhoneCode(
	context: Context,
	type: ResolvedType,
	phone: string,
	where: string,
): Promise<PreparedPhoneCode<AnyUser | null>> {
	const settings = phoneOfType(type, where);
	const e164 = normalizePhone(phone);
	if (e164 === null) {
		throw new UserInvalidError(
			`${where}: the phone number is in no international form (E.164)`,
			{
				issues: [{ path: [settings.field], message: NOT_E164 }],
				userType: type.name,
			},
		);
	}
	await countCodeByPhone(context, type, e164, where);
	const challenge = mintSecret();
	return Object.freeze({
		challenge,
		send: sendOnce(where, () => issuePhoneCode(context, type, e164, challenge)),
	});
}

/**
 * Issues a code under `challenge` for the holder of `phone` and, unless
 * `signInCode.live` is `'all'`, spends every other sign-in code they had; for nobody, `null` — or, with `signUp`, a
 * code under {@link signUpHolder}, whose confirmation creates the user. An
 * inactive holder is `null` either way.
 */
async function issuePhoneCode(
	context: Context,
	type: ResolvedType,
	phone: string,
	challenge: string,
): Promise<IssuedPhoneCode<AnyUser | null> | null> {
	const record = await holderOfPhone(context, type, phone);
	if (record !== null && !record.active) return null;
	if (record === null && type.phone?.signUp !== true) return null;

	const holder = record?.id ?? signUpHolder(context, type, phone);
	const { secret, code, expiresAt } = await issueCode(context, {
		kind: 'signInCode',
		userId: holder,
		address: phone,
		ttlMs: context.config.tokenTtlMs.signInCode,
		secret: challenge,
	});
	// `'latest'`: one live code per user — the e-mailed one included — or per number.
	if (context.config.signInCodeLive === 'latest') {
		await keepOnlyLatest(context, holder, 'signInCode', secret);
	}
	return {
		code,
		challenge: secret,
		phone,
		expiresAt,
		user: record === null ? null : toUser(context, record),
	};
}
