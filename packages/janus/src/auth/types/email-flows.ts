/**
 * What a user type with an e-mail answers besides: a sign-in code, a
 * verification link and, with a password, a reset link.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { Id } from '../../ids/id';
import type { PreparedCode, PreparedRequest } from './prepared';
import type { SignedIn, SignInOptions, SignInResult } from './sign-in';

/** A one-time token, given to the application once, to send by e-mail. */
export interface IssuedToken {
	readonly token: string;
	/** The address to send it to. */
	readonly email: string;
	readonly expiresAt: Date;
}

/** An e-mailed sign-in code: send `code`, keep `challenge` for the confirmation. */
export interface IssuedCode<U> {
	/** Six digits, for the visitor to type. Put it in the e-mail, and nowhere else. */
	readonly code: string;
	/**
	 * The secret the code is checked against. **Keep it with the visitor** —
	 * a short-lived cookie, or the code form's body — never in the e-mail,
	 * a URL or a log.
	 */
	readonly challenge: string;
	/** The address to send the code to. */
	readonly email: string;
	readonly expiresAt: Date;
	readonly user: U;
}

/**
 * What a user type with an e-mail answers besides: signing in with a code
 * sent to it, no password needed.
 *
 * `Answer` is {@link SignInResult} when the type may have a second factor:
 * the code proves the e-mail, and an active factor is still asked for.
 *
 * With `signInCode.signUp`, `Holder` is `U | null` — an address nobody holds
 * is sent a code too — and `Answer` says whether the user was `created`.
 */
export interface SignInCodeApi<U, Answer = SignedIn<U>, Holder = U> {
	readonly signInCode: {
		/**
		 * Issues a code for the user of this type holding this e-mail, or
		 * answers `null` when there is none, or they are inactive. With
		 * `signInCode.signUp`, an address nobody holds is issued one too
		 * (`user: null`) and nothing is written until it is confirmed; `null`
		 * is then an inactive holder, or what is no address. **Never tell
		 * the visitor which**: answer the same page either way, and in the same
		 * time — send the e-mail off the request's path.
		 *
		 * Every call issues a new challenge with five attempts of its own, and
		 * spends the earlier ones (none under `signInCode.live: 'all'`): only
		 * the last code sent works, and a new
		 * `request` is five guesses more. **Throttled per address**, whether
		 * anybody holds it or not: past five requests in 10 minutes
		 * (`janus({ mail: { throttle } })`), `MAIL_THROTTLED` with
		 * `retryAfter`, and no code. Rate-limit it per client too.
		 */
		request(email: string): Promise<IssuedCode<Holder> | null>;
		/**
		 * `request` in two steps, for an application that sends the code off
		 * the visitor's request: counts the address — `MAIL_THROTTLED` with
		 * `retryAfter` past the limit — looks nobody up, and mints the
		 * `challenge` to give the visitor now, whoever holds the address.
		 * `send()` on the answer does the rest, once.
		 */
		prepare(email: string): Promise<PreparedCode<Holder>>;
		/**
		 * Checks the code against its challenge, marks the e-mail verified —
		 * the code reached the inbox — and signs the user in. **An e-mail
		 * proved for the first time drops the password, the second factor and the avatar,
		 * and signs out every session** before the new one opens, as for a
		 * link. An e-mail already verified changes nothing.
		 *
		 * With `signInCode.signUp`, the code of an address nobody held **creates
		 * the user**, its e-mail proved (`created: true`) — unless the
		 * application's `signUp` refuses: `TOKEN_UNKNOWN`.
		 *
		 * A challenge takes **five attempts**: a code that does not match is
		 * `CODE_INVALID` with `attemptsLeft`, and the fifth spends it. An
		 * unknown, spent or lapsed challenge is `TOKEN_UNKNOWN`, `TOKEN_SPENT`
		 * or `TOKEN_EXPIRED`; `TOKEN_SPENT` too, for a code sent to the user,
		 * once `update` or `changeEmail.confirm` moved the e-mail (`TOKEN_STALE` for an address
		 * written outside janus, or a write that raced the request or the
		 * confirmation); an inactive user is `USER_INACTIVE`.
		 */
		confirm(
			challenge: string,
			code: string,
			options?: SignInOptions,
		): Promise<Answer>;
	};
}

/** What `resetPassword.confirm` takes besides the token and the password. */
export interface ResetPasswordConfirmOptions<U> {
	/**
	 * Runs once the token was read and is usable (not unknown, spent, lapsed
	 * or stale), **before the token is spent, the password set, the e-mail
	 * marked verified or any session ended**: throw to refuse (an account
	 * whose sign-in is delegated elsewhere). What is thrown is rethrown as it
	 * is and nothing was written, so the token is still valid. It does not
	 * run for a token that is not usable: that one is refused as `confirm`
	 * always refused it. The read and the spend are two steps: a token spent
	 * in between is refused as spent, and a hook that did not run before the
	 * spend (the read found nothing usable, the spend did) runs right after it,
	 * before the password is written: the link is then lost, nothing else.
	 */
	readonly beforeConfirm?: (user: U) => void | Promise<void>;
}

/** What a user type with an e-mail and a password answers besides. */
export interface ResetPasswordApi<U> {
	readonly resetPassword: {
		/**
		 * Issues a reset token for the user of this type holding this e-mail, or
		 * answers `null` when there is none. **Never tell the visitor which**:
		 * answer the same page either way. The user's earlier reset tokens are
		 * spent: only the last one sent works. **Throttled per address**,
		 * whether anybody holds it or not: past five requests in 10 minutes
		 * (`janus({ mail: { throttle } })`), `MAIL_THROTTLED` with
		 * `retryAfter`, and no token.
		 */
		request(
			email: string,
		): Promise<(IssuedToken & { readonly user: U }) | null>;
		/**
		 * `request` in two steps, for an application that sends the link off
		 * the visitor's request: counts the address — `MAIL_THROTTLED` with
		 * `retryAfter` past the limit — and looks nobody up. `send()` on the
		 * answer does the rest, once.
		 */
		prepare(
			email: string,
		): Promise<PreparedRequest<IssuedToken & { readonly user: U }>>;
		/**
		 * Redeems the token, sets the password, marks the e-mail verified — the
		 * link proved it — and **signs the user out everywhere**. Every other
		 * reset token of the user is spent, as by `changePassword` and
		 * `setPassword`. Opens no session: call `signIn` next if that is your
		 * policy.
		 *
		 * **With several user types**, a token issued to a user of another type
		 * is `TOKEN_UNKNOWN` here, and it is spent. A page that does not know
		 * the type — an anonymous reset page — calls the root's
		 * `janus.resetPassword.confirm` instead.
		 *
		 * `options.beforeConfirm` runs with the user once the token is known
		 * to be usable and **before anything is written**: throw to refuse
		 * (see `ResetPasswordConfirmOptions`).
		 */
		confirm(
			token: string,
			password: string,
			options?: ResetPasswordConfirmOptions<U>,
		): Promise<U>;
		/**
		 * Looks up who a reset token was issued to **without spending it**:
		 * the user's id, or `null` when the token cannot be redeemed. An
		 * unknown, spent, lapsed or stale token (sent to an e-mail the user no
		 * longer has), a user gone since and a user of another type all answer
		 * `null`, the same way and with no other signal, so the method cannot
		 * be used to tell users apart. Writes nothing: no attempt is counted,
		 * and the token is still valid afterwards.
		 *
		 * For an application that must refuse a reset on state of its own
		 * before the visitor types a password. Needs a token store that
		 * implements the optional `findToken` (the built-in stores do);
		 * `UNSUPPORTED` otherwise.
		 */
		inspect(token: string): Promise<Id | null>;
	};
}
