/** `passkeys.registrationOptions`: a challenge, and the options the browser needs. */

import {
	EmailUnverifiedError,
	SecondFactorError,
	UserInactiveError,
} from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type Context, emailOf, getRecord, idOf } from '../context';
import { issueOneTime } from '../one-time';
import { assertPhoneProved, isActive } from '../second-factor/factor';
import { hashSecret } from '../secrets';
import type { PasskeyRegistrationOptions, UserRef } from '../types';
import { requirePasskeys } from './wiring';

/**
 * Refuses a user who cannot hold a passkey: unknown, inactive, or — unless
 * `passkeys.firstFactor` is on — without an active TOTP: a passkey is then
 * only ever registered beside one. With it, a type that has an e-mail needs
 * that e-mail verified: a passkey that signs in alone must never belong to
 * someone who squatted an address (a password reset or an e-mail proof of the
 * real owner would not remove it otherwise).
 */
export function assertCanHold(
	record: {
		readonly id: string;
		readonly active: boolean;
		readonly fields: Parameters<typeof emailOf>[1];
		readonly emailVerifiedAt: Date | null;
		readonly phoneVerifiedAt?: Date;
		readonly secondFactor: Parameters<typeof isActive>[0];
	},
	type: ResolvedType,
	where: string,
	firstFactor: boolean,
): void {
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
		});
	}
	// The first proof of the e-mail drops every passkey with the factor, and
	// a passkey that signs in alone must never belong to a squatter.
	if (
		emailOf(type, record.fields) !== null &&
		record.emailVerifiedAt === null
	) {
		throw new EmailUnverifiedError(
			`${where}: the e-mail is not verified — a passkey is registered after it is proved`,
			{ userId: record.id, userType: type.name },
		);
	}
	// And so does the first proof of a phone number.
	assertPhoneProved(type, record, where, 'a passkey is registered');
	if (!firstFactor && !isActive(record.secondFactor)) {
		throw new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			`${where}: the user has no active TOTP — a passkey is only registered beside one`,
			{ userId: record.id, userType: type.name },
		);
	}
}

export async function registrationOptions(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	where: string,
): Promise<PasskeyRegistrationOptions> {
	const { settings, store } = requirePasskeys(context, where);
	const record = await getRecord(context, idOf(user), type.name, where);
	assertCanHold(record, type, where, settings.firstFactor);

	const existing = await store.listUserPasskeys(record.id);
	const name = emailOf(type, record.fields) ?? record.id;
	const { secret, expiresAt } = await issueOneTime(context, {
		kind: 'passkeyRegistration',
		userId: record.id,
		address: '',
		ttlMs: context.config.tokenTtlMs.passkeyRegistration,
	});
	// One live registration per user, as for a step-up: issued first, the
	// others spent after, so requests that race leave at most one.
	await context.store.tokens.spendUserTokens(
		record.id,
		'passkeyRegistration',
		context.clock.now(),
		hashSecret(secret),
	);
	const options = await settings.verifier.registrationOptions({
		rp: settings.rp,
		// Opaque and stable: the same user always gets the same handle, so an
		// authenticator that already holds a credential for them is recognised.
		user: {
			handle: Buffer.from(record.id, 'utf8').toString('base64url'),
			name,
			displayName: name,
		},
		challenge: secret,
		exclude: existing.map((passkey) => ({
			credentialId: passkey.credentialId,
			transports: passkey.transports,
		})),
		...(settings.firstFactor ? { discoverable: true } : {}),
	});
	return { options, challenge: secret, expiresAt };
}
