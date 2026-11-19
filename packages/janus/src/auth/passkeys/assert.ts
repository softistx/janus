/**
 * The check a passkey sign-in and a passkey step-up share: the credential is
 * the user's, the verifier accepts the assertion for the challenge derived
 * from the token's secret, the counter did not go backwards — and the use is
 * recorded.
 */

import type { Context } from '../context';
import { emit } from '../events';
import type { PasskeyRecord, UserRecord } from '../port/types';
import { requireSettings } from '../second-factor/factor';
import { type AssertionPurpose, assertionChallenge } from './challenge';
import { requirePasskeys } from './wiring';

/**
 * Whether the counter went backwards. A stored or a received `0` is an
 * authenticator without a counter, never a regression.
 */
export function regressed(stored: number, received: number): boolean {
	return received !== 0 && stored !== 0 && received <= stored;
}

/** The credential id a browser's JSON names, or `null` when it names none. */
export function credentialIdOf(assertion: unknown): string | null {
	const id = (assertion as { id?: unknown } | null | undefined)?.id;
	return typeof id === 'string' && id !== '' ? id : null;
}

/**
 * Checks `assertion` for `user` against the challenge derived from `secret`.
 * `true` when it verified and its use is recorded (counter, `backedUp` and
 * `lastUsedAt`); `false` for everything a visitor can cause — a response of
 * the wrong shape, a credential that is not the user's, a response that does
 * not verify, a counter that went backwards (which also emits
 * `user.passkeyCloneSuspected`, the passkey staying active) and a use another
 * call recorded first. The caller answers `false` as a code that does not
 * match; only an unexpected failure throws.
 */
export async function acceptAssertion(
	context: Context,
	user: UserRecord,
	given: {
		readonly assertion: unknown;
		readonly purpose: AssertionPurpose;
		readonly secret: string;
		/** Asks user verification whatever `passkeys.userVerification` says. */
		readonly requireUserVerified?: boolean;
	},
	where: string,
): Promise<boolean> {
	const { store } = requirePasskeys(context, where);
	const sealer = requireSettings(
		context,
		where,
		'a passkey is being confirmed',
	).sealer;
	const id = credentialIdOf(given.assertion);
	if (id === null) return false;
	const held = await store.findPasskey(id);
	if (held === null || held.userId !== user.id) return false;

	return checkAssertion(
		context,
		user,
		held,
		{
			assertion: given.assertion,
			expectedChallenge: assertionChallenge(
				sealer,
				given.purpose,
				given.secret,
			),
			requireUserVerified: given.requireUserVerified ?? false,
		},
		where,
	);
}

/**
 * The checks every passkey use shares once the stored credential is known:
 * the verifier accepts `assertion` for `expectedChallenge`, user verification
 * holds where it is required, the counter did not go backwards, and the use
 * is recorded — conditionally on the counter read. `false` for everything a
 * visitor can cause; a clone suspicion also emits
 * `user.passkeyCloneSuspected`, the passkey staying active.
 *
 * `requireUserVerified` asks the authenticator's user verification whatever
 * `passkeys.userVerification` says: a passkey that is the only factor must
 * have verified the user.
 */
export async function checkAssertion(
	context: Context,
	user: UserRecord,
	held: PasskeyRecord,
	given: {
		readonly assertion: unknown;
		readonly expectedChallenge: string;
		readonly requireUserVerified: boolean;
		/** Called after the assertion verified and before its use is recorded. */
		readonly beforeRecord?: () => Promise<void>;
	},
	where: string,
): Promise<boolean> {
	const { settings, store } = requirePasskeys(context, where);
	const suspected = () =>
		emit(context, 'user.passkeyCloneSuspected', user, context.clock.now(), {
			passkey: { credentialId: held.credentialId, name: held.name },
		});
	const rp = given.requireUserVerified
		? { ...settings.rp, userVerification: 'required' as const }
		: settings.rp;
	const verified = await settings.verifier.verifyAuthentication({
		rp,
		response: given.assertion,
		expectedChallenge: given.expectedChallenge,
		credential: held,
	});
	if (!verified.ok) {
		if (verified.reason === 'counterRegression') await suspected();
		return false;
	}
	if (verified.credentialId !== held.credentialId) return false;
	// The verifier is the application's to replace: `required` is held here too.
	if (rp.userVerification === 'required' && !verified.userVerified) {
		return false;
	}
	// The verifier is the application's to replace: the rule is held here too.
	if (regressed(held.counter, verified.counter)) {
		await suspected();
		return false;
	}
	await given.beforeRecord?.();

	const recorded = await store.recordPasskeyUse(
		user.id,
		held.credentialId,
		{
			// A received 0 after a counted history never lowers the stored one.
			counter: Math.max(held.counter, verified.counter),
			backedUp: verified.backedUp,
			lastUsedAt: context.clock.now(),
		},
		held.counter,
	);
	return recorded !== null;
}
