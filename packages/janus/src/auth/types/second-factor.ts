/**
 * What a user type with a password, or with an e-mail and no password, answers besides once `janus()` is given a
 * `secondFactor`: a TOTP second factor, from enrolment to the code `signIn`
 * asks for.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { SecondFactorSignedIn, SignedIn, SignInOptions } from './sign-in';
import type { UserRef, WriteOptions } from './user';

/**
 * What `secondFactor.confirm` and `secondFactor.recover` take besides the
 * options of every sign-in: a `guard` of your policy.
 */
export interface SecondFactorSignInOptions<U> extends SignInOptions {
	/**
	 * Runs once the code (or recovery code) verified and the user is known,
	 * **before the code is spent and before any session or device token
	 * exists**: throw to refuse (an upstream account that was disabled). What
	 * is thrown is rethrown as it is; nothing is opened, so no token and no
	 * cookie exist to revoke. The challenge stays as it was, so a refused
	 * user can try again. It runs after the built-in `USER_INACTIVE` refusal
	 * and only for a code that matched.
	 */
	readonly guard?: (user: U) => void | Promise<void>;
}

/** What `secondFactor.enroll` answers: show both, keep neither. */
export interface SecondFactorEnrolment {
	/** The TOTP secret, in base32: for a user who types it in instead of scanning. */
	readonly secret: string;
	/** The `otpauth://` URI to render as a QR code. */
	readonly uri: string;
}

/**
 * What `secondFactor.activate` and `regenerateRecoveryCodes` answer: the user,
 * and **ten recovery codes, shown once**. Only their hashes are stored, so no
 * call answers them again.
 */
export interface RecoveryCodesIssued<U> {
	readonly user: U;
	/** `xxxxx-xxxxx`, each accepted once by `secondFactor.recover`. */
	readonly recoveryCodes: readonly string[];
}

/** What one `secondFactor.reseal` call did to its page of users. */
export interface SecondFactorResealed {
	/** Users the call visited, with or without a factor. */
	readonly scanned: number;
	/** Secrets now sealed under the first key by this call. */
	readonly resealed: number;
	/** Secrets already under the first key, left alone. */
	readonly current: number;
	/** Users who changed between the read and the write: run again. */
	readonly skipped: number;
	/** Secrets no key held opens (a key dropped too early): left as they are, and counted, so one user never stops the run. */
	readonly unreadable: number;
	/** Pass it as `after` for the next call; `null` once the last user was visited. */
	readonly nextCursor: string | null;
}

/** What `secondFactor.spendRecoveryCode` answers: the user, and how many codes are left. No session. */
export interface SpentRecoveryCode<U> {
	readonly user: U;
	/** The user's recovery codes still unused, this one spent. `0`: regenerate them. */
	readonly recoveryCodesLeft: number;
}

/** What `secondFactor.recover` answers: the session, and how many codes are left. */
export type RecoveredSignIn<U> = SignedIn<U> & {
	/** Always `'recovery'`: how to tell this sign-in from `confirm`'s `'totp'`. */
	readonly method: 'recovery';
	/** The user's recovery codes still unused, this one spent. `0`: regenerate them. */
	readonly recoveryCodesLeft: number;
};

/**
 * What a user type with a password, or with an e-mail and no password,
 * answers besides, once `janus()` is given a
 * `secondFactor`: a TOTP second factor, from the first QR code to the code
 * `signIn` asks for.
 *
 * A factor is **enrolled** by `enroll`, **active** once `activate` accepted a
 * first code, and gone after `disable`. Only an active one is asked for.
 */
export interface SecondFactorApi<U> {
	readonly secondFactor: {
		/**
		 * Mints a TOTP secret, seals it onto the user, and answers it with the
		 * URI to show as a QR code. The factor waits for `activate`; a factor
		 * already waiting is replaced. `SECOND_FACTOR_ACTIVE` when one is active;
		 * `EMAIL_UNVERIFIED` when the type holds an e-mail never verified (the
		 * first proof would remove the factor); `activate` refuses the same.
		 */
		enroll(
			user: UserRef,
			options?: WriteOptions,
		): Promise<SecondFactorEnrolment>;
		/**
		 * Checks a first code from the app, and makes the factor active: from
		 * then on `signIn` asks for a code. Answers the user and ten recovery
		 * codes, **shown once**. `CODE_INVALID` when the code does not match,
		 * `SECOND_FACTOR_NOT_ENROLLED` before `enroll`.
		 */
		activate(
			user: UserRef,
			code: string,
			options?: WriteOptions,
		): Promise<RecoveryCodesIssued<U>>;
		/**
		 * Replaces the user's recovery codes with ten new ones, answered once,
		 * on a fresh code from the app: the old ones stop working.
		 * `CODE_INVALID` when the code does not match or was already used,
		 * `SECOND_FACTOR_NOT_ENROLLED` without an active factor.
		 *
		 * It takes **five attempts per user per 15-minute window**, counted by
		 * the store: a code that does not match is `CODE_INVALID` with
		 * `attemptsLeft`, and past the fifth every call is `CODE_INVALID` with
		 * `attemptsLeft: 0`, the right code included, until the next window —
		 * with `reason: 'throttled'` and `retryAfter`, the seconds until it
		 * frees. A code accepted — here, or at sign-in — starts the count again.
		 */
		regenerateRecoveryCodes(
			user: UserRef,
			code: string,
			options?: WriteOptions,
		): Promise<RecoveryCodesIssued<U>>;
		/**
		 * Spends one **recovery code** outside a sign-in — to turn the factor off
		 * from a session that already stands, say. Opens no session, sends no
		 * event and no sign-in notice. `CODE_INVALID` when the code is not one
		 * of the user's or was already used, `SECOND_FACTOR_NOT_ENROLLED`
		 * without an active factor, `NOT_FOUND` for an unknown user.
		 *
		 * It takes the **five attempts per user per 15-minute window**
		 * `regenerateRecoveryCodes` takes, in the same count: past the fifth
		 * every call is `CODE_INVALID` with `attemptsLeft: 0`,
		 * `reason: 'throttled'` and `retryAfter`, the right code included.
		 */
		spendRecoveryCode(
			user: UserRef,
			code: string,
			options?: WriteOptions,
		): Promise<SpentRecoveryCode<U>>;
		/** Removes the factor, active or waiting, and its recovery codes. A user without one is answered as is. */
		disable(user: UserRef, options?: WriteOptions): Promise<U>;
		/**
		 * Redeems `signIn`'s challenge with a code, and opens the session.
		 *
		 * A challenge takes **five attempts**: a code that does not match is
		 * `CODE_INVALID` with `attemptsLeft`, and the fifth spends the challenge.
		 * A code is accepted once, so a replay is `CODE_INVALID` too. An unknown,
		 * spent or lapsed challenge is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or
		 * `TOKEN_EXPIRED`: sign in again.
		 *
		 * The `device` given to `signIn` is not carried by the challenge: give
		 * it here again.
		 */
		confirm(
			challenge: string,
			code: string,
			options?: SecondFactorSignInOptions<U>,
		): Promise<SecondFactorSignedIn<U, 'totp'>>;
		/**
		 * Redeems `signIn`'s challenge with a **recovery code** instead of the
		 * app's, for a user whose phone is gone, and opens the session. The
		 * code is spent; `recoveryCodesLeft` says how many remain.
		 *
		 * The challenge's attempts are the ones `confirm` counts, and it is
		 * refused the same ways. A code that does not match, or was already
		 * used, is `CODE_INVALID` with `attemptsLeft`; the same code used by
		 * two sign-ins at once opens one session, and the other call is
		 * `VERSION_CONFLICT`.
		 */
		recover(
			challenge: string,
			code: string,
			options?: SecondFactorSignInOptions<U>,
		): Promise<RecoveredSignIn<U>>;
		/**
		 * How many recovery codes the user still holds — what `recover`
		 * answered as `recoveryCodesLeft`, read again for whoever did not see
		 * that answer: a `user.recoveryCodeUsed` listener, which carries the
		 * user's id only, or a security settings page. `null` when the user
		 * has no active factor, so no codes to count; `NOT_FOUND` for an
		 * unknown id. Writes nothing.
		 */
		recoveryCodesLeft(user: UserRef): Promise<number | null>;
		/**
		 * Seals the TOTP secrets of up to `batch` users (default 100, at most
		 * 100) again under the first of `secondFactor.keys`, so the old key can
		 * be dropped without waiting for every user to sign in. Loop on
		 * `nextCursor` until it is `null`; a run that reports `skipped` or
		 * `resealed` above 0 is followed by one more pass from the start, until
		 * both are 0 and `unreadable` is 0.
		 *
		 * Sends no event and changes nothing but the secret, `updatedAt` and `version`. Idempotent (a secret already under the first key is left alone), safe
		 * to run twice at once (each write is conditional on the version read:
		 * the loser counts `skipped`), and resumable from any `nextCursor`.
		 * Recovery codes are hashes and cannot be sealed again: new ones come
		 * from `regenerateRecoveryCodes`. A `batch` that is not a positive
		 * integer, or an `after` this package did not mint, is a `TypeError` /
		 * `INVALID_CURSOR`.
		 */
		reseal(input?: {
			readonly batch?: number;
			readonly after?: string | null;
		}): Promise<SecondFactorResealed>;
	};
}
