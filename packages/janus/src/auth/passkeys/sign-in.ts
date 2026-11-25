/** `passkeys.signIn`: a session from a passkey alone. */

import { CredentialError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type AnyUser, type Context, findRecord, toUser } from '../context';
import { deviceHint, reportNewDevice } from '../devices';
import { spendOneTime, unknownOneTime } from '../one-time';
import { openSession } from '../sessions';
import { AMR } from '../sessions/amr';
import type { PasskeySignInOptions, SignedIn } from '../types';
import { refuseAfterPassword } from '../users/sign-in';
import { checkAssertion, credentialIdOf } from './assert';
import { SIGN_IN_ADDRESS } from './sign-in-options';
import { requireFirstFactor } from './wiring';

/**
 * The challenge is spent first, once: a failed attempt costs the visitor a new
 * `signInOptions`, and nothing a visitor sends is guessable. Then the passkey
 * names the user — the store is the scope, so a credential of another store
 * is unknown here — and the assertion is checked with user verification
 * required. The user's state is refused only once the assertion verified, so
 * only a holder is told, and before the use is recorded.
 *
 * The `guard` option runs last of the refusals, once the assertion verified
 * and before the use is recorded or a session opened.
 *
 * No TOTP code is asked: a verified passkey is the whole proof, whether or
 * not the user holds a TOTP.
 */
export async function signInWithPasskey(
	context: Context,
	type: ResolvedType,
	given: {
		readonly challenge: unknown;
		readonly response: unknown;
		readonly options: PasskeySignInOptions<AnyUser> | undefined;
	},
	where: string,
): Promise<SignedIn<AnyUser>> {
	// Before anything is spent: a wiring mistake costs the visitor nothing.
	const { store } = requireFirstFactor(context, where);
	const device = deviceHint(context, given.options, where);
	const guard = guardOf(given.options, where);
	const challenge = given.challenge;
	if (typeof challenge !== 'string' || challenge === '') {
		throw unknownOneTime(where, 'challenge');
	}
	const token = await spendOneTime(
		context,
		challenge,
		'passkeyRegistration',
		where,
		'challenge',
	);
	// A registration's challenge is no sign-in's.
	if (token.address !== SIGN_IN_ADDRESS)
		throw unknownOneTime(where, 'challenge');

	const refuse = () =>
		new CredentialError(
			'CREDENTIALS_INVALID',
			`${where}: the passkey was not accepted`,
			{ reason: 'passkey', userType: type.name },
		);
	const id = credentialIdOf(given.response);
	if (id === null) throw refuse();
	const held = await store.findPasskey(id);
	if (held === null) throw refuse();
	const record = await findRecord(context, held.userId, type.name);
	if (record === null) throw refuse();
	// A discoverable credential carries the user handle it was made for.
	const handle = userHandleOf(given.response);
	// With nobody named before the ceremony, WebAuthn requires the handle.
	if (
		handle === null ||
		handle !== Buffer.from(record.id, 'utf8').toString('base64url')
	) {
		throw refuse();
	}

	const accepted = await checkAssertion(
		context,
		record,
		held,
		{
			assertion: given.response,
			expectedChallenge: challenge,
			requireUserVerified: true,
			beforeRecord: async () => {
				refuseAfterPassword(type, record, where);
				// Your policy, with nothing opened or recorded yet.
				await guard?.(toUser(context, record));
			},
		},
		where,
	);
	if (!accepted) throw refuse();

	const signedIn = await openSession(
		context,
		type,
		record,
		device,
		false,
		AMR.passkey,
	);
	await reportNewDevice(context, signedIn);
	return signedIn;
}

/** The `guard` option, or `undefined`; a `TypeError` for a value that is not a function. */
function guardOf(
	options: PasskeySignInOptions<AnyUser> | undefined,
	where: string,
): ((user: AnyUser) => void | Promise<void>) | undefined {
	const guard = options?.guard;
	if (guard !== undefined && typeof guard !== 'function') {
		throw new TypeError(`${where}: options.guard must be a function`);
	}
	return guard;
}

/** The user handle a browser's assertion carries, or `null` when it has none. */
function userHandleOf(response: unknown): string | null {
	const handle = (
		response as { response?: { userHandle?: unknown } } | null | undefined
	)?.response?.userHandle;
	return typeof handle === 'string' && handle !== '' ? handle : null;
}
