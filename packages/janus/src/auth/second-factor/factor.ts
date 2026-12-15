import {
	EmailUnverifiedError,
	PhoneChangeNeedsProofError,
} from '../../errors/janus-error';
import type { ResolvedConfig, ResolvedType } from '../config';
import { type Context, emailOf, phoneOf } from '../context';
import type { SecondFactorRecord, UserRecord } from '../port/types';
import { seal, unseal } from '../sealing';
import { fromBase32, matchStep } from '../totp';

/**
 * What the second factor's flows share: its configuration, its states, and
 * the one check of a code against a sealed secret.
 *
 * A factor is **enrolled** once `enroll` wrote it, **active** once a first
 * code confirmed it, and gone after `disable`. Only an active one is asked
 * for at sign-in.
 */

export type Settings = NonNullable<ResolvedConfig['secondFactor']>;

type ActiveFactor = SecondFactorRecord & { readonly confirmedAt: Date };

export const isActive = (
	factor: SecondFactorRecord | null,
): factor is ActiveFactor => factor !== null && factor.confirmedAt !== null;

/**
 * Refuses a factor on an account whose e-mail is not proved: the first proof
 * (`proveFirstEmail`) drops whatever factor stands, so one enrolled before it
 * would vanish unannounced. A type without an e-mail has nothing to prove.
 */
export function assertEmailProved(
	type: ResolvedType,
	record: UserRecord,
	where: string,
	what: string,
): void {
	if (!emailProved(type, record)) {
		throw new EmailUnverifiedError(
			`${where}: the e-mail is not verified — ${what} after it is proved`,
			{ userId: record.id, userType: type.name },
		);
	}
}

/** Whether the e-mail of `record` is proved, or the type has none to prove. */
export function emailProved(
	type: ResolvedType,
	record: Pick<UserRecord, 'fields' | 'emailVerifiedAt'>,
): boolean {
	return (
		emailOf(type, record.fields) === null || record.emailVerifiedAt !== null
	);
}

/** Whether the phone of `record` is proved, or the type or the user has none. */
export function phoneProved(
	type: ResolvedType,
	record: Pick<UserRecord, 'fields' | 'phoneVerifiedAt'>,
): boolean {
	return (
		phoneOf(type, record.fields) === null ||
		record.phoneVerifiedAt !== undefined
	);
}

/**
 * Refuses a factor or a passkey on an account whose phone number is set and
 * unproved: its first proof would drop whatever stands, as an e-mail's does.
 * A type without a phone, or a user without a number, has nothing to prove.
 */
export function assertPhoneProved(
	type: ResolvedType,
	record: Pick<UserRecord, 'id' | 'fields' | 'phoneVerifiedAt'>,
	where: string,
	what: string,
): void {
	if (!phoneProved(type, record)) {
		throw new PhoneChangeNeedsProofError(
			`${where}: the phone number is not verified — ${what} after it is proved (changePhone), or once it is removed`,
			{ userId: record.id, userType: type.name },
		);
	}
}

/** The configuration, or a wiring refusal: no keys, no second factor. */
export function requireSettings(
	context: Context,
	where: string,
	why: string,
): Settings {
	const configured = context.config.secondFactor;
	if (configured === null) {
		throw new TypeError(
			`${where}: ${why}, and janus() was given no secondFactor — pass secondFactor: { issuer, keys }`,
		);
	}
	return configured;
}

/**
 * Checks a code against the user's secret. Answers the factor as it is to be
 * written — the step accepted, and the secret sealed again under the first
 * key when an older one sealed it — or `null` for a code that does not match,
 * or was already used.
 */
export function acceptCode(
	configured: Settings,
	record: UserRecord,
	factor: SecondFactorRecord,
	code: string,
	now: Date,
	where: string,
): SecondFactorRecord | null {
	const { plain, keyId } = unseal(
		configured.sealer,
		factor.secret,
		record.id,
		where,
	);
	const step = matchStep(fromBase32(plain), code, now, factor.lastStep);
	if (step === null) return null;
	return {
		...factor,
		lastStep: step,
		secret:
			keyId === configured.sealer.sealWith
				? factor.secret
				: seal(configured.sealer, plain, record.id),
	};
}
