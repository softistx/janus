import type { ResolvedType } from '../config';
import { type Context, emailOf, writeUser } from '../context';
import type { UserRecord } from '../port/types';
import { seal } from '../sealing';
import { mintTotpSecret, otpauthUri } from '../totp';
import type { SecondFactorEnrolment, UserRef, WriteOptions } from '../types';
import {
	assertEmailProved,
	assertPhoneProved,
	isActive,
	requireSettings,
} from './factor';
import { refusal } from './refusal';

/** Writes a factor waiting for its first code, and answers the secret to show. */
export async function enrollFactor(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	options: WriteOptions | undefined,
	where: string,
): Promise<SecondFactorEnrolment> {
	const configured = requireSettings(
		context,
		where,
		'a second factor is being enrolled',
	);
	const secret = mintTotpSecret();

	const written = await writeUser(
		context,
		user,
		type,
		options,
		where,
		(record) => {
			if (isActive(record.secondFactor)) {
				throw refusal(
					type,
					'SECOND_FACTOR_ACTIVE',
					"the user's second factor is active — disable it first",
					where,
					record,
				);
			}
			assertEmailProved(type, record, where, 'a second factor is enrolled');
			assertPhoneProved(type, record, where, 'a second factor is enrolled');
			accountOf(type, record, where);
			return {
				secondFactor: {
					method: 'totp',
					secret: seal(configured.sealer, secret, record.id),
					confirmedAt: null,
					lastStep: null,
					recoveryCodes: [],
				},
			};
		},
	);

	return {
		secret,
		uri: otpauthUri(configured.issuer, accountOf(type, written, where), secret),
	};
}

/**
 * The account name the authenticator app shows: the login a password type
 * signs in with, else the e-mail of a passwordless type.
 */
function accountOf(
	type: ResolvedType,
	record: UserRecord,
	where: string,
): string {
	if (type.password !== null) {
		return String(record.fields[type.password.login]);
	}
	const email = emailOf(type, record.fields);
	if (email === null) {
		throw new TypeError(
			`${where}: the ${type.name} type has no password and the user has no e-mail, so a second factor has no account name`,
		);
	}
	return email;
}
