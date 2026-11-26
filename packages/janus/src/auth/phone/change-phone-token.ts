/**
 * The challenge a change of phone issues and checks: a step-up's token whose
 * `address` is the NEW number, with a code scoped to this flow.
 *
 * It is a `stepUp` token so that the user's one live step-up, the attempts
 * and the lifetime are the step-up's own; what keeps it from confirming
 * anything else is the address — `stepUp.confirm` refuses a phone as
 * `TOKEN_UNKNOWN` — and the scope the code is hashed under, which no other
 * flow's check carries.
 */

import { UserInvalidError } from '../../errors/janus-error';
import { NOT_E164, normalizePhone, type ResolvedType } from '../config';
import { type Context, phoneOf, validateFields } from '../context';
import { issueCode } from '../one-time';
import type { UserRecord } from '../port/types';
import { hashSecret } from '../secrets';

/** What scopes a change of phone's code. Renamed, every code in flight would stop working. */
export const CHANGE_PHONE_SCOPE = 'janus/changePhone\0';

/**
 * Validates `phone` as the user's new number — in E.164, then by the type's
 * own schema, the other fields as they are — and gives it back in E.164. The
 * number the user already holds **proved** is `USER_INVALID`: nothing to
 * prove. The same number unproved is allowed: confirming proves it.
 */
export async function newPhoneOf(
	type: ResolvedType,
	user: UserRecord,
	phone: string,
	field: string,
	where: string,
): Promise<string> {
	const e164 = normalizePhone(phone);
	if (e164 === null) {
		throw new UserInvalidError(
			`${where}: the phone number is in no international form (E.164)`,
			{ issues: [{ path: [field], message: NOT_E164 }], userType: type.name },
		);
	}
	await validateFields(type, { ...user.fields, [field]: e164 }, where);
	const held = phoneOf(type, user.fields);
	if (
		user.phoneVerifiedAt !== undefined &&
		held !== null &&
		normalizePhone(held) === e164
	) {
		throw new UserInvalidError(
			`${where}: the new number is the user's current, proved one — there is nothing to prove`,
			{
				issues: [{ path: [field], message: 'is the proved phone of the user' }],
				userType: type.name,
			},
		);
	}
	return e164;
}

/**
 * Issues the code for the validated new number, and spends the user's other
 * step-ups — issued first, spent after, so requests that race leave at most
 * one live.
 */
export async function issueChangePhoneCode(
	context: Context,
	user: UserRecord,
	phone: string,
): Promise<{
	readonly secret: string;
	readonly code: string;
	readonly expiresAt: Date;
}> {
	const issued = await issueCode(context, {
		kind: 'stepUp',
		userId: user.id,
		address: phone,
		ttlMs: context.config.tokenTtlMs.stepUp,
		codeScope: CHANGE_PHONE_SCOPE,
	});
	await context.store.tokens.spendUserTokens(
		user.id,
		'stepUp',
		context.clock.now(),
		hashSecret(issued.secret),
	);
	return issued;
}
