/**
 * The one-time tokens store: what a token is for, its record, and the port a
 * store implements for them.
 *
 * Part of the store port; the rules every implementation keeps are in
 * `./index`.
 */

import type { Id } from '../../../ids/id';

/**
 * What a one-time token is for. A token redeemed for another purpose is
 * unknown.
 *
 * - `verifyEmail`, `resetPassword`: a link sent by e-mail.
 * - `secondFactor`: the challenge a sign-in answers when the user has a second
 *   factor, redeemed with a code from their app — and the count of a user's
 *   attempts at `regenerateRecoveryCodes`, a token of this kind whose secret
 *   nobody is given, never redeemed, only counted.
 * - `signInCode`: a code sent by e-mail to sign in without a password.
 * - `magicLink`: a link sent by e-mail to sign in without a password. A kind
 *   of its own, so a sign-in code's challenge — which the visitor holds —
 *   never signs anyone in as a link, nor a link's token as a challenge.
 * - `stepUp`: a signed-in user's confirmation of a sensitive action — a code
 *   sent by e-mail, or, with an active second factor, a code from their app.
 *   A kind of its own, so a sign-in code never confirms an action nor an
 *   action's code signs anyone in. `changePhone` reuses it with the new
 *   number in E.164 as `address`: the code's hash is scoped
 *   (`janus/changePhone\0`), and `stepUp.confirm` refuses a phone address.
 * - `changeEmail`: a link sent by e-mail to a user's new address, to confirm
 *   it. A kind of its own, so a verification link — which proves the address
 *   the user already holds — never changes an address, nor this one verifies
 *   the current one.
 * - `socialFlow`: the state of one social sign-in or link in progress, held
 *   between the redirect to the provider and its callback. Its secret is in
 *   the flow cookie; `address` is `''` and `codeHash` is the keyed hash that
 *   binds the cookie's contents. A kind of its own, so no e-mailed token
 *   completes a social flow nor a flow's secret redeems as an e-mailed one.
 * - `passkeyRegistration`: the challenge of one passkey registration in
 *   progress. A kind of its own, so no other token completes a registration.
 */
export type TokenKind =
	| 'verifyEmail'
	| 'resetPassword'
	| 'secondFactor'
	| 'signInCode'
	| 'magicLink'
	| 'stepUp'
	| 'changeEmail'
	| 'socialFlow'
	| 'passkeyRegistration';

/** A one-time token, as a store holds it: its hash, never its secret. */
export interface TokenRecord {
	/** `sha256` of the token's secret, hex. Unique across the store. */
	readonly tokenHash: string;
	readonly kind: TokenKind;
	/**
	 * Who the token is for: a user's id — or, for a count of attempts stored
	 * under no user and for a `signInCode` sent to a number that signs up on
	 * it, a keyed hash (base64url) that is no user id. Kept verbatim either way.
	 */
	readonly userId: Id;
	/**
	 * The e-mail the token was sent to — the one a verification marks
	 * verified; for `changeEmail`, the new address the user will hold; for a
	 * `signInCode` sent to a phone, the number in E.164 (`+237600000001`); for
	 * a `stepUp` of `changePhone`, the new number the user will hold, also in
	 * E.164.
	 */
	readonly address: string;
	/**
	 * For a second-factor challenge, the RFC 8176 methods the first factor
	 * proved, for the session to open with. Optional and additive: a store
	 * that does not keep it loses only those methods, and the session then
	 * opens with the second factor's own. A store that keeps it answers it
	 * as written, and omits it when none were given.
	 */
	readonly amr?: readonly string[];
	/**
	 * For a token redeemed with an e-mailed code — `signInCode`, and a
	 * `stepUp` sent by e-mail — the code's hash, keyed
	 * by the token's secret, so the tokens alone do not reveal it. For
	 * `changeEmail`, the address it replaces, keyed by the secret the same way.
	 * A `stepUp` of `changePhone` hashes its code under the scope
	 * `janus/changePhone\0`, so no other flow's check matches it.
	 * `null` for every other kind: the core writes it so, and a store keeps what it is
	 * given.
	 */
	readonly codeHash: string | null;
	/**
	 * How many codes were tried against it: `0` at insertion, and one more on
	 * every {@link TokenStore.countAttempt}. What bounds the attempts at a
	 * six-digit code.
	 */
	readonly attempts: number;
	readonly expiresAt: Date;
	/** `null` until spent. Once set, never changes. */
	readonly spentAt: Date | null;
	readonly createdAt: Date;
}

/** One-time tokens. Ephemeral by construction. */
export interface TokenStore {
	/**
	 * Stores a new token. Idempotent under retry: when a token with this hash
	 * exists, it writes nothing.
	 */
	insertToken(record: TokenRecord): Promise<void>;

	/**
	 * **The most important method on this port.** Spends the token and answers
	 * it **as it was before this call**.
	 *
	 * - `spentAt: null` in the answer means *this call* spent it. Exactly one
	 *   call ever sees that.
	 * - `spentAt` set means it was already spent, and nothing was written.
	 * - `null` means no token of this `kind` has this hash — including one the
	 *   store has already dropped. A token of the other kind is not touched.
	 * - **`userId`, when given, is part of the match**: a token issued to
	 *   another user is answered `null` and **not spent**, in the same
	 *   conditional write, so a race cannot spend a token the caller does not
	 *   own. Left out, any user's token matches.
	 *
	 * **One conditional write, never a read followed by a write.** A reset token
	 * two concurrent requests both redeem is an account takeover: twenty
	 * concurrent calls must produce exactly one answer with `spentAt: null`, and
	 * the conformance suite runs exactly that. In MongoDB this is one
	 * `findOneAndUpdate` returning the document *before* the update.
	 *
	 * A lapsed token is spent all the same. Comparing `expiresAt` is the core's
	 * job, after the call, so a lapsed token can never be retried.
	 */
	consumeToken(
		tokenHash: string,
		kind: TokenKind,
		at: Date,
		userId?: Id,
	): Promise<TokenRecord | null>;

	/**
	 * Counts one attempt at a code against a token, and answers the token **as
	 * it is after this call**.
	 *
	 * - An **unspent** token of this `kind` has `attempts` one higher, and is
	 *   answered with it. Twenty concurrent calls answer twenty distinct
	 *   counts: one conditional write, never a read followed by a write — a
	 *   count two guesses both read is a guess for free.
	 * - A **spent** token is answered as it is, and nothing is written. A
	 *   store keeps a spent token, answered as spent, until its `expiresAt`:
	 *   dropping it sooner would start a count over.
	 * - `null` means no token of this `kind` has this hash.
	 *
	 * A **lapsed** token is counted all the same, or answered `null` by a store
	 * that already dropped it — as for `consumeToken`, comparing `expiresAt` is
	 * the core's job, after the call.
	 *
	 * Whether the count is past the limit, and whether the code matches, is the
	 * core's decision, after the call; spending the token is `consumeToken`.
	 */
	countAttempt(tokenHash: string, kind: TokenKind): Promise<TokenRecord | null>;

	/**
	 * Spends every **unspent** token of one user and one `kind` at `at` —
	 * but the one whose hash is `except`, when given — and answers how many
	 * it spent. What issuing a sign-in code calls, sparing the code it just
	 * issued, so only the last code sent works — and so for a sign-in link,
	 * a reset link and a step-up (a sign-in code or link under `live: 'all'`
	 * calls it once confirmed, with no `except`); and what writing a password calls, so no reset link and no
	 * second-factor challenge opened with the old one survives.
	 *
	 * - A spent token keeps its `spentAt`: it never changes once set.
	 * - A token of another `kind`, or of another user, is not touched.
	 * - An expired token is spent all the same, or not counted by a store that
	 *   already dropped it.
	 * - `0` for a user with none: an absence, not a failure.
	 *
	 * Each token is spent by a conditional write, as `consumeToken` spends
	 * one: a token `consumeToken` spends at the same moment is counted by
	 * exactly one of the two calls.
	 */
	spendUserTokens(
		userId: Id,
		kind: TokenKind,
		at: Date,
		except?: string,
	): Promise<number>;

	/**
	 * Deletes every token of one user, spent or not, and answers how many.
	 * What deleting a user calls: a token holds the e-mail it was sent to, which
	 * must not outlive the user until its expiry.
	 */
	deleteUserTokens(userId: Id): Promise<number>;

	/**
	 * **Optional capability.** Reads a token **as it is**, writing nothing:
	 * no attempt is counted and nothing is spent. What
	 * `secondFactor.passkeyOptions` calls to re-derive a challenge's passkey
	 * options without using the challenge up.
	 *
	 * - A token of this `kind` is answered as stored — a spent or lapsed one
	 *   included, so the core can tell which refusal it is owed.
	 * - `null` means no token of this `kind` has this hash, including a lapsed
	 *   one the store has already dropped (a store with its own expiry). A token of another kind is not answered.
	 */
	findToken?(tokenHash: string, kind: TokenKind): Promise<TokenRecord | null>;

	/**
	 * **Optional capability.** Deletes every token — spent or not, of any kind
	 * and any user — whose `expiresAt` is at or before `before`, and answers how
	 * many. Never one whose `expiresAt` is later, spent or not: a spent token is
	 * kept until it lapses, or a count would start over.
	 *
	 * What collects the sign-in and mail throttles' counts, which are ordinary
	 * tokens under a keyed-hash user id that `deleteUserTokens` never reaches.
	 * A store with its own expiry — a TTL index, a key TTL — does not implement
	 * it; `collectExpired()` reads its presence.
	 */
	deleteExpiredTokens?(before: Date): Promise<number>;
}
