/**
 * What an instance with several user types answers at its root for a
 * verification link: the confirmation, whatever the user's type.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { IssuedToken } from './email-flows';
import type { PreparedRequest } from './prepared';
import type { UserRef, WriteOptions } from './user';

/**
 * What an instance with several user types answers at its root when at least
 * one has an e-mail: the confirmation of a verification link, whatever the
 * user's type.
 */
export interface AnyTypeVerifyEmailApi<U> {
	readonly verifyEmail: {
		/**
		 * Confirms an e-mail for a page that does not know the user's type:
		 * spends the link's token, reads the user it was issued to, whatever
		 * their type, and then does what that type's `confirm` does — the same
		 * write, events and refusals. The answer's `type` says which type it
		 * was.
		 *
		 * **Call it from a `POST`**, never from the `GET` of the link. An
		 * unknown, spent or lapsed token is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or
		 * `TOKEN_EXPIRED`; a user gone since, or of a type with no e-mail, is
		 * `TOKEN_UNKNOWN`; a user whose e-mail is no longer the one the link
		 * was sent to is `TOKEN_STALE`. A user written in between is
		 * `VERSION_CONFLICT`.
		 *
		 * `options.firstProof` works as on each type's `confirm`. `options.user`
		 * binds the link to that user, whatever the type: a token issued to
		 * another user is `TOKEN_UNKNOWN`, not spent, and nothing is written.
		 *
		 * `send` and `proveFirst` stay on each type:
		 * `janus.admin.verifyEmail.send(...)`.
		 */
		confirm(token: string, options?: VerifyEmailOptions): Promise<U>;
	};
}

/** What a user type with an e-mail answers besides. */
export interface VerifyEmailApi<U> {
	/**
	 * **An administrator's flag**: sets `emailVerified` to `verified`, for an
	 * address checked out of band, and nothing else. It is `update` for that
	 * one field: the password, avatar and second factor are kept, and no
	 * session, API key or token is revoked or spent. Sends `user.emailVerified`
	 * when it turned the flag on; turning it off sends nothing. A flag already
	 * as asked is no write and no event. Works on an inactive user.
	 *
	 * **It does not do what `verifyEmail.proveFirst` does.** `proveFirst` is
	 * the first proof of an address by the application's own proof of the
	 * inbox, and it removes whatever somebody who signed up with that address
	 * before its owner set: password, avatar, second factor, sessions. Use it
	 * when the address was proved by you for a person signing in; use
	 * `setEmailVerified` when an administrator vouches for an address of an
	 * account that stays as it is. Marking an address verified here lets
	 * anything that trusts a verified e-mail (a link, a code, a social
	 * match) act on it without the takeover-proofing, so call it only for an
	 * address you checked, with an id your server chose.
	 *
	 * Turning the flag off makes the next first sign-in by link or code
	 * apply the first proof again. `ifVersion` in `options` makes a user
	 * written in between a `VERSION_CONFLICT`; an unknown id is `NOT_FOUND`.
	 */
	setEmailVerified(
		user: UserRef,
		verified: boolean,
		options?: WriteOptions,
	): Promise<U>;
	readonly verifyEmail: {
		/**
		 * Issues a token for the user's current e-mail. Sending it is yours.
		 * **Throttled per user**: past five in 10 minutes
		 * (`janus({ mail: { throttle } })`), `MAIL_THROTTLED` with
		 * `retryAfter`, and no token.
		 */
		send(user: UserRef): Promise<IssuedToken>;
		/**
		 * An anonymous resend of the verification, in two steps: counts the
		 * address — **per address**, `MAIL_THROTTLED` with `retryAfter` past
		 * the limit — and looks nobody up. `send()` on the answer, run off the
		 * request, issues a token for the active user of this type who holds
		 * the address and has not verified it, and answers `null` for anybody
		 * else (nobody, an inactive user, an address already verified), so the
		 * visitor's answer is the same whichever it was. Sending it is yours.
		 */
		prepare(
			email: string,
		): Promise<PreparedRequest<IssuedToken & { readonly user: U }>>;
		/**
		 * Redeems a token and marks the e-mail verified. A token sent to an
		 * e-mail the user has since changed is `TOKEN_STALE`.
		 *
		 * **With several user types**, a token issued to a user of another type
		 * is `TOKEN_UNKNOWN` here, and it is spent. A page that does not know
		 * the type — an anonymous confirmation page — calls the root's
		 * `janus.verifyEmail.confirm` instead.
		 *
		 * **`{ user }` binds the link to the signed-in user.** Without it, anyone
		 * holding the link confirms: somebody who signs up with another person's
		 * address and asks for a link has the real owner verify the squatter's
		 * account. With the user the page knows, a link issued to somebody else is
		 * `TOKEN_UNKNOWN`, **not spent**, and nothing is written.
		 *
		 * **`{ firstProof: true }` makes the link a first proof of the
		 * address.** With open sign-up, somebody can register an address they
		 * do not own and choose its password; the real owner then follows the
		 * link. For an e-mail never proved, the option applies what
		 * `magicLink.confirm` does: one write marks it verified and drops the
		 * password, the avatar and the second factor (active or waiting, with its
		 * recovery codes), every session is revoked and the reset links and
		 * second-factor challenges are spent, before and after the write; it
		 * sends `user.emailVerified`, then `user.passwordChanged` and
		 * `user.secondFactorDisabled` when they apply. The owner then sets a
		 * new password through `resetPassword`. An e-mail already proved is
		 * confirmed as without the option, and nothing is dropped. Without the
		 * option, the password and factor are kept, as before. A write landing
		 * between the read and the proof is a `VERSION_CONFLICT` with nothing
		 * proved and the link spent (no retry, unlike `proveFirst`: ask for a new
		 * link).
		 */
		confirm(token: string, options?: VerifyEmailOptions): Promise<U>;
		/**
		 * Applies the first proof of the user's e-mail **the application made
		 * itself** — an invitation token it issued to the address and the
		 * person followed: exactly what `magicLink.confirm` and
		 * `signInCode.confirm` do to an e-mail never proved, with no link and
		 * no code. In one write it marks the e-mail verified and drops the
		 * password, the avatar and the second factor — active or waiting, with its
		 * recovery codes — and it revokes every session and spends the reset
		 * links and second-factor challenges, before the write and after it.
		 * Sends `user.emailVerified`, then `user.passwordChanged` when a
		 * password was dropped and `user.secondFactorDisabled` when an active
		 * factor was. Answers `{ user, proved: true }`.
		 *
		 * An e-mail already proved changes nothing and sends nothing:
		 * `{ user, proved: false }`.
		 *
		 * **Privileged: janus checks no credential.** Call it only after your
		 * server verified its own proof of the inbox, with the user from that
		 * proof's record — never with an id a request supplied: whoever
		 * chooses it drops anybody's password, second factor and avatar.
		 *
		 * **Call it before `setPassword` and before `signInProven`**: it drops
		 * the password and revokes every session, so a password set or a
		 * session opened before it is gone after it.
		 *
		 * Counts nothing in the mail or the sign-in throttle, sends no e-mail
		 * and issues no token. An inactive user is `USER_INACTIVE`; a
		 * malformed id, an unknown one or one of another type is `NOT_FOUND`;
		 * a user written between the read and the proof is read again and the
		 * proof retried **once**: `proved: false` when that write proved the
		 * e-mail, `VERSION_CONFLICT` with nothing proved when it changed the
		 * address (the proof you hold is for the address you read) or when
		 * the retry conflicts too, `USER_INACTIVE` when it deactivated the
		 * user. Running the proof twice is harmless.
		 *
		 * **The address you hold is checked.** Given a `User` — an object
		 * carrying the type's e-mail field — it compares that address,
		 * normalised as e-mails are, with the one it reads, on the first read
		 * and on the retry read: a different one is `VERSION_CONFLICT` and
		 * nothing is proved. Given a bare id, or an object without the e-mail
		 * field, it proves the current address.
		 */
		proveFirst(user: UserRef): Promise<FirstProof<U>>;
	};
}

/** Options of `verifyEmail.confirm`. */
export interface VerifyEmailOptions {
	/** Treat the link as the first proof of an address never proved: drop the password, second factor and avatar set before it. */
	readonly firstProof?: boolean;
	/**
	 * Binds the confirmation to one user: the signed-in user, in the same
	 * shape `send(user)` takes. A token issued to another user (or, at the
	 * root, one that resolves to another user) is `TOKEN_UNKNOWN`, as an
	 * unknown token is; **it is not spent and nothing is written**, so its
	 * rightful owner can still use it. The check is part of the store's spend,
	 * not a read before it. Left out, any holder of the link confirms. A `user` key that is present but holds `undefined` or `null` (`{ user: session?.user }` with no session) is refused as `TOKEN_UNKNOWN` and **never confirms unbound**.
	 */
	readonly user?: UserRef;
}

/** What `verifyEmail.proveFirst` answers: the user, and whether this call proved the e-mail. */
export interface FirstProof<U> {
	/** The user after the call: `emailVerified` is `true` either way. */
	readonly user: U;
	/**
	 * `true` when the e-mail had never been proved and this call proved it,
	 * dropping the password, the second factor and the avatar and revoking every
	 * session; `false` when it was already proved, and nothing changed.
	 */
	readonly proved: boolean;
}
