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
import { isLegacy, relyingPartyFor, rpIdOf } from './relying-party';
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

/** The user handle a browser's assertion carries: `null` when it carries none, `false` when it is not a string. */
export function userHandleOf(assertion: unknown): string | null | false {
	const handle = (
		assertion as { response?: { userHandle?: unknown } } | null | undefined
	)?.response?.userHandle;
	if (handle === undefined || handle === null || handle === '') return null;
	return typeof handle === 'string' ? handle : false;
}

/**
 * The user handle `held` was created with: the one stored (an imported
 * credential keeps its authenticator's), or the one derived from the user id.
 */
export function expectedUserHandle(
	held: Pick<PasskeyRecord, 'userHandle'>,
	user: Pick<UserRecord, 'id'>,
): string {
	return held.userHandle ?? Buffer.from(user.id, 'utf8').toString('base64url');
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
		/**
		 * The relying party the challenge was issued for; the instance's when
		 * absent. A credential registered under another is refused: a challenge
		 * for one `rpId` never signs a credential in under another.
		 */
		readonly rpId?: string;
		/**
		 * The assertion must carry the user handle (a discoverable sign-in that
		 * named nobody first). Otherwise a handle it carries is still compared
		 * when the record holds one or is legacy; a record with neither is not
		 * checked, as before.
		 */
		readonly userHandleRequired?: boolean;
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
	// The record's own relying party, and only when the challenge was issued
	// for it: a legacy credential whose entry is gone (sunset) finds none.
	const recordRpId = rpIdOf(settings, held);
	const party =
		recordRpId === (given.rpId ?? settings.rp.rpId)
			? relyingPartyFor(settings, recordRpId)
			: null;
	if (party === null) return false;
	// The handle is the authenticator's report, not signed: it is one more
	// consistency check, never the proof.
	const handle = userHandleOf(given.assertion);
	if (handle === false) return false;
	if (handle === null) {
		if (given.userHandleRequired === true) return false;
	} else if (
		(given.userHandleRequired === true ||
			held.userHandle !== undefined ||
			isLegacy(settings, held)) &&
		handle !== expectedUserHandle(held, user)
	) {
		return false;
	}
	const rp = given.requireUserVerified
		? { ...party, userVerification: 'required' as const }
		: party;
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
