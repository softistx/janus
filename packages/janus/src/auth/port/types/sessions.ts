/**
 * The sessions store: a session's record, and the port a store implements for
 * them.
 *
 * Part of the store port; the rules every implementation keeps are in
 * `./index`.
 */

import type { Id } from '../../../ids/id';

/** A session's id: a UUIDv7 minted by the core, as a user's is. */
export type SessionId = string;

/**
 * A session, as a store holds it.
 *
 * **No secret is stored, ever.** The core mints 32 random bytes, hands the store
 * `sha256(secret)` as `tokenHash`, and gives the plain secret to the
 * application once. A dump of the store cannot be replayed.
 */
export interface SessionRecord {
	readonly id: SessionId;
	/** `sha256` of the session token, hex. Unique across the store. */
	readonly tokenHash: string;
	readonly userId: Id;
	/**
	 * When credentials were last presented — at the sign-in, or since by a
	 * step-up on this session — not when the session was last extended.
	 */
	readonly authenticatedAt: Date;
	readonly expiresAt: Date;
	/** `null` while the session stands. */
	readonly revokedAt: Date | null;
	readonly createdAt: Date;
	/**
	 * What the sign-in said of the client — a user agent, a device name — for a
	 * list of sessions to show. Absent on a session opened without one, and on
	 * a record written before this field existed. Not a credential, and never
	 * trusted.
	 */
	readonly device?: string;
	/**
	 * When the session was last used: set when it opens, and moved each time
	 * `authenticate` extends it, so a busy session is written at most once per
	 * `renewAfter`. Absent on a record written before this field existed.
	 */
	readonly lastUsedAt?: Date;
	/**
	 * The RFC 8176 authentication methods proved so far (`pwd`, `hwk`, `user`,
	 * `otp`, `mfa`, `fed`…): those of the sign-in, extended by each step-up on
	 * this session. Absent on a record written before this field existed,
	 * which reads as `[]`. `authenticatedAt` is the time of the last proof.
	 */
	readonly amr?: readonly string[];
}

/**
 * Sessions. Derived state: losing them all signs everybody out, which recovers.
 *
 * **Expiry is the core's decision, not the store's.** A store may still hold a
 * lapsed session or may already have dropped it — a TTL index is an
 * optimisation, and this interface treats it as one. A read answers a present
 * record **verbatim**, lapsed or revoked, and may answer `null` once its expiry
 * has passed. What it must never do is answer a record it has *changed*.
 */
export interface SessionStore {
	/**
	 * Stores a new session. Idempotent under retry: when a session with this id
	 * exists, it writes nothing.
	 */
	insertSession(record: SessionRecord): Promise<void>;

	/** The session whose token hashes to this, verbatim, or `null`. */
	findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;

	/**
	 * Moves `expiresAt`, **only while the session is not revoked**, and answers
	 * the record as written.
	 *
	 * `null` when there is no such session or it has been revoked — an extension
	 * racing a revocation must never bring the session back. Whether it is
	 * *allowed* to be extended yet is the core's decision, made before the call.
	 *
	 * When `lastUsedAt` is given it is written in the same step; `device` and
	 * every other field stay as they were.
	 */
	extendSession(
		id: SessionId,
		expiresAt: Date,
		lastUsedAt?: Date,
	): Promise<SessionRecord | null>;

	/**
	 * Raises `authenticatedAt` to `at` (it never lowers it: the later of the
	 * stored stamp and `at` wins), **only while the session is not
	 * revoked**, and answers the record as written: what a step-up calls once
	 * the user proved again, on this session, who they are. `expiresAt` and
	 * every other field stay as they were.
	 *
	 * `null` when there is no such session or it has been revoked — a
	 * confirmation racing a revocation must never bring the session back.
	 * Whether the session may be confirmed — standing, not lapsed — is the
	 * core's decision, made before the call.
	 *
	 * When `amr` is given it is **added to** the session's `amr` in the same
	 * step (a set union: methods already held stay, in order, and the new ones
	 * follow); without it `amr` stays as it was. The merge is one atomic write
	 * (`$max` and `$addToSet` in MongoDB, `greatest()` in SQL), so two
	 * racing confirmations never lose a method nor move the stamp backwards.
	 */
	reauthenticateSession(
		id: SessionId,
		at: Date,
		amr?: readonly string[],
	): Promise<SessionRecord | null>;

	/**
	 * Revokes one session. `true` when the session exists — revoked by this call
	 * or already — and `false` when there is none.
	 *
	 * A session already revoked keeps its first `revokedAt`.
	 */
	revokeSession(id: SessionId, at: Date): Promise<boolean>;

	/**
	 * Revokes every standing session of one user, except `except` when given —
	 * "sign out everywhere else". When `issuedBefore` is given, only the
	 * sessions whose `createdAt` is strictly earlier are revoked, so a session
	 * opened since that instant stands. Answers how many this call revoked; `0`
	 * is an answer, not a failure.
	 */
	revokeUserSessions(
		userId: Id,
		at: Date,
		except?: SessionId,
		issuedBefore?: Date,
	): Promise<number>;

	/**
	 * Deletes every session of one user — standing, revoked or lapsed — and
	 * answers how many. `0` is an answer, not a failure. What deleting a user
	 * calls: a revoked session still names who held it. A lapsed session the
	 * store already dropped is not there to count.
	 */
	deleteUserSessions(userId: Id): Promise<number>;

	/**
	 * **Optional capability.** The standing sessions of one user: not revoked,
	 * and whose `expiresAt` is after `now`. Any order; the core sorts. `[]` for
	 * a user with none. Served by an index on the user — it runs for an admin
	 * screen, not on the request path.
	 *
	 * A store without it still serves everything else; `auth.sessions.list` and
	 * `auth.sessions.revoke` throw `UNSUPPORTED`, naming this method and the
	 * `sessions` slot.
	 */
	listUserSessions?(userId: Id, now: Date): Promise<readonly SessionRecord[]>;

	/**
	 * **Optional capability.** Deletes every session whose `expiresAt` is at or
	 * before `before`, and answers how many.
	 *
	 * A store with its own expiry — a TTL index, a key TTL — does not implement
	 * it. The core reads its presence rather than assuming it, and
	 * `collectExpired()` throws `UNSUPPORTED`, naming this method and the
	 * `sessions` slot, when it is absent.
	 */
	deleteExpiredSessions?(before: Date): Promise<number>;
}
