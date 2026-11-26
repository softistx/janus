/**
 * What a user type with a phone answers besides: proving a new number from
 * the account — a code sent to it, confirmed on the user's own session.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { IssuedPhoneCode } from './phone-code';
import type { RequestLike } from './session';
import type { UserRef } from './user';

/**
 * Changing, or first proving, a user's phone number from their account: a
 * code is sent to the **new** number, and typing it on the user's own session
 * moves them there — proved, since the code reached the phone. `update` can
 * set a number but never proves one, and refuses to move it for a user who
 * holds a second factor or a passkey; this is the way.
 */
export interface ChangePhoneApi<U> {
	readonly changePhone: {
		/**
		 * Issues a code for the new number `phone`, normalised to E.164 — a
		 * number in no international form is `USER_INVALID`, and so is the number
		 * the user already holds proved. **Gate it**: behind a fresh sign-in
		 * (`assertFresh`) or a step-up, since whoever moves the number takes over
		 * every code sent to it. Send `code` to `phone` — `janus` sends nothing —
		 * and keep `challenge` with the user, never in the message.
		 *
		 * Five attempts per challenge; the user's other step-up challenges are
		 * spent, so only the last one works. **Throttled** per user
		 * (`MAIL_THROTTLED` with `retryAfter`, and no code) and per number, in
		 * the bucket `phoneCode.request` counts in. Nothing changes until
		 * `confirm`. Whether somebody already holds the number is **not**
		 * checked here — it would tell who has an account; `confirm` refuses
		 * `LOGIN_TAKEN`. An unknown user is `NOT_FOUND`, an inactive one
		 * `USER_INACTIVE`. A type with no phone is a `TypeError`.
		 */
		request(user: UserRef, phone: string): Promise<IssuedPhoneCode<U>>;
		/**
		 * Checks the code against its challenge on the session `request`
		 * presents, spends the challenge, writes the number and marks it
		 * verified. **Nothing is dropped**: password, second factor, passkeys
		 * and sessions stay, as the account's own holder proved the number.
		 * Emits `user.phoneChanged` (with `formerPhone`) when the number moved.
		 *
		 * The challenge is confirmed on its user's own session only: no session,
		 * a revoked or another user's, is `TOKEN_UNKNOWN` — and the attempt
		 * counted. A wrong code is `CODE_INVALID` with `attemptsLeft`; the last
		 * attempt spends the challenge. `TOKEN_SPENT`, `TOKEN_EXPIRED` as for
		 * any code; an e-mailed or sign-in challenge is `TOKEN_UNKNOWN` here, as
		 * a change-of-phone challenge is `TOKEN_UNKNOWN` at `stepUp.confirm`.
		 * A number another user of the type holds is `LOGIN_TAKEN` — the challenge already
		 * spent; an inactive user is `USER_INACTIVE`. A user written in
		 * between is `VERSION_CONFLICT`.
		 */
		confirm(request: RequestLike, challenge: string, code: string): Promise<U>;
	};
}
