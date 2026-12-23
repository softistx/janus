/**
 * What a user type with a `phone` answers besides: signing in with a code
 * the application sends to the number — by SMS, or any channel it picks.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { PreparedRequest } from './prepared';
import type { SignedIn, SignInOptions } from './sign-in';

/** What every user of a type with a `phone` carries beside {@link UserBase}. */
export interface PhoneProof {
	/** Whether the user proved they hold their current phone number: a code sent to it was confirmed. */
	readonly phoneVerified: boolean;
}

/**
 * A sign-in code for a phone: send `code` to `phone`, keep `challenge` for
 * the confirmation. `Holder` is the user it was issued for — `null` too,
 * on a type with `phone: { signUp: true }`, for a number nobody holds yet.
 */
export interface IssuedPhoneCode<Holder> {
	/** Six digits, for the visitor to type. Put it in the message, and nowhere else. */
	readonly code: string;
	/**
	 * The secret the code is checked against. **Keep it with the visitor** —
	 * a short-lived cookie, or the code form's body — never in the message,
	 * a URL or a log.
	 */
	readonly challenge: string;
	/** The number to send the code to, in E.164: `+237600000001`. */
	readonly phone: string;
	readonly expiresAt: Date;
	/** Who confirming signs in; `null` for a number that signs up on its first code. */
	readonly user: Holder;
}

/**
 * A phone code's prepared request: counted, its `challenge` minted before
 * anybody is looked up, so it goes to the visitor now, whoever holds the
 * number. `send()` looks the number up and issues under it, once.
 */
export interface PreparedPhoneCode<Holder>
	extends PreparedRequest<IssuedPhoneCode<Holder>> {
	/**
	 * The secret the code will be checked against. **Keep it with the
	 * visitor**, never in the message, a URL or a log.
	 */
	readonly challenge: string;
}

/**
 * Signing in with a code sent to the user's phone, no password needed — the
 * application sends it; `janus` issues and checks it. The e-mailed code,
 * `signInCode`, stays on a type that has an e-mail too: one code is live per
 * user, whichever channel sent it — every one under `signInCode.live: 'all'`.
 *
 * `Answer` is what a sign-in other than the password's answers on this type
 * (`SignInResult` where a second factor may be asked for). `Holder` is the
 * user a code is issued for: `U | null` with `phone: { signUp: true }`.
 */
export interface PhoneCodeApi<U, Answer = SignedIn<U>, Holder = U> {
	readonly phoneCode: {
		/**
		 * Issues a code for the user of this type holding this number —
		 * normalised to E.164 first — or answers `null` when there is none, or
		 * they are inactive. With `signUp`, a number nobody holds gets a code
		 * too, with `user: null`, and its user is created on the confirmation.
		 * **Never tell the visitor which**: answer the same page either way,
		 * and send the message off the request's path.
		 *
		 * A number in no international form is `USER_INVALID`, before anything
		 * is counted. Every call issues a new challenge with five attempts and
		 * spends the user's earlier codes, the e-mailed one included.
		 * **Throttled per number**, whether anybody holds it or not: past five
		 * requests in 10 minutes (`janus({ mail: { throttle } })`'s numbers, in a
		 * count of its own), `MAIL_THROTTLED` with `retryAfter`, and no code.
		 */
		request(phone: string): Promise<IssuedPhoneCode<Holder> | null>;
		/**
		 * `request` in two steps: checks and counts the number, looks nobody
		 * up, and mints the `challenge` to give the visitor now. `send()` on the
		 * answer does the rest, once.
		 */
		prepare(phone: string): Promise<PreparedPhoneCode<Holder>>;
		/**
		 * Checks the code against its challenge, marks the phone verified, and
		 * signs the user in — creating them first, for a number that signs up.
		 * **A phone proved for the first time drops the password and the second
		 * factor, and signs out every session and API key**, as an e-mail's first
		 * proof does. A phone already verified changes nothing.
		 *
		 * Five attempts per challenge: a wrong code is `CODE_INVALID` with
		 * `attemptsLeft`. `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` as for
		 * the e-mailed code — an e-mailed code's challenge is `TOKEN_UNKNOWN`
		 * here —, `TOKEN_SPENT` once `update` moved the number (`TOKEN_STALE` when a write raced the confirmation),
		 * `USER_INACTIVE`, and `USER_INVALID` for a sign-up the schema refuses.
		 */
		confirm(
			challenge: string,
			code: string,
			options?: SignInOptions,
		): Promise<Answer>;
	};
}
