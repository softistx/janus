/**
 * What every configuration answers, whatever its user types.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type {
	Authenticated,
	Principal,
	RequestLike,
	ServiceKeyAuthenticated,
	Session,
} from './session';
import type { UserRef } from './user';

/** What every configuration answers, whatever its user types. */
export interface SharedApi<U extends { readonly type: string }> {
	/**
	 * With `apiKey: true`, a key-shaped bearer is also accepted: it answers a
	 * {@link Principal} you narrow on `via` (`'session'` or `'apiKey'`). A key
	 * has no session, is never fresh and renews nothing. Without it, a
	 * key-shaped bearer answers `null` (anonymous). Needs `janus({ apiKeys })`,
	 * a `TypeError` otherwise.
	 */
	authenticate<T extends U['type'] = U['type']>(
		request: RequestLike,
		options: {
			readonly type?: T;
			readonly apiKey: true;
			readonly service: true;
		},
	): Promise<
		Principal<Extract<U, { readonly type: T }>> | ServiceKeyAuthenticated | null
	>;
	/**
	 * With `apiKey: true`, a key-shaped bearer is also accepted: it answers a
	 * {@link Principal} you narrow on `via` (`'session'` or `'apiKey'`). A key
	 * has no session, is never fresh and renews nothing. A **service key** is
	 * anonymous here, so existing code never meets a key with no user; add
	 * `service: true` (above) to accept one.
	 */
	authenticate<T extends U['type'] = U['type']>(
		request: RequestLike,
		options: { readonly type?: T; readonly apiKey: true },
	): Promise<Principal<Extract<U, { readonly type: T }>> | null>;
	/**
	 * Who a request belongs to, or `null` for an anonymous one.
	 *
	 * Reads `Authorization: Bearer`, then `X-Session-Token`, then the cookie:
	 * **the first credential present wins, not the first valid one.** A lapsed
	 * or revoked session, a user gone or inactive, or a user of another type
	 * than `options.type` is anonymous. Renews a sliding session in passing.
	 *
	 * **An outage is not anonymous**: a store that cannot answer rejects with
	 * `STORE_FAILED`. Answer 503, never 401.
	 */
	authenticate<T extends U['type'] = U['type']>(
		request: RequestLike,
		options?: { readonly type?: T; readonly apiKey?: false },
	): Promise<Authenticated<Extract<U, { readonly type: T }>> | null>;

	/** Revokes the session a request presents. `false` when it presents none, or an unknown one. */
	signOut(request: RequestLike): Promise<boolean>;

	/**
	 * Revokes every session of a user, but `except` and, when `issuedBefore` is
	 * given, the ones created at or after it. Answers how many.
	 */
	signOutEverywhere(
		user: UserRef,
		options?: {
			readonly except?: string;
			/** Revokes only the sessions created strictly before this instant. */
			readonly issuedBefore?: Date;
		},
	): Promise<number>;

	/**
	 * One user's sessions, for an admin or "your devices" screen. Needs a
	 * sessions store that implements `listUserSessions`: `UNSUPPORTED`
	 * otherwise.
	 */
	readonly sessions: {
		/**
		 * The user's standing sessions — not revoked, not lapsed — newest first,
		 * without their tokens. `device` is the `deviceLabel` the sign-in gave;
		 * `lastUsedAt` moves when `authenticate` renews the session (at most once
		 * per `renewAfter`), so it is as fresh as that. Both are absent on a
		 * session opened before they existed. `[]` for a user with none, or an
		 * id that is no user's.
		 */
		list(user: UserRef): Promise<readonly Session[]>;
		/**
		 * Revokes one of the user's standing sessions. `false` — and nothing is
		 * revoked — when the session is not this user's, is already revoked or
		 * lapsed, or does not exist: a session id taken off a URL cannot reach
		 * another user's.
		 */
		revoke(user: UserRef, sessionId: string): Promise<boolean>;
		/**
		 * Raises one of the user's standing sessions after the user proved who
		 * they are again — on another instance, by their own means: the
		 * session's `authenticatedAt` becomes `at` (now by default, and never
		 * earlier than it already was) and its `amr` gains `amr`, each method
		 * once, as a step-up does. `true` once written.
		 *
		 * **Privileged: nothing is checked here, the application carries the
		 * proof.** Call it only after your server verified one.
		 *
		 * `false` — and nothing is written — when the session is not this
		 * user's, is revoked or lapsed, or does not exist. An `amr` that is no
		 * list of RFC 8176 methods, an `at` that is no date or after now, or any
		 * other option is a `TypeError`. Needs a sessions store that implements
		 * `listUserSessions`: `UNSUPPORTED` otherwise.
		 */
		reauthenticate(
			user: UserRef,
			sessionId: string,
			options: {
				readonly amr?: readonly string[];
				readonly at?: Date;
			},
		): Promise<boolean>;
	};

	/** The user with this id, whatever their type, or `null`. */
	findUser(id: string): Promise<U | null>;

	/** The user with this id, whatever their type, or `NOT_FOUND`. */
	getUser(id: string): Promise<U>;

	/** The session cookie, as `Set-Cookie` values. Synchronous. */
	readonly cookie: {
		readonly name: string;
		serialize(token: string, session: Session): string;
		clear(): string;
	};

	/**
	 * Deletes lapsed sessions and lapsed one-time tokens — the throttles' counts
	 * included — from the stores that implement `deleteExpiredSessions` /
	 * `deleteExpiredTokens`, and answers how many in all. `UNSUPPORTED` when
	 * neither does — a store with its own TTL does not need to.
	 */
	collectExpired(): Promise<number>;

	/** The user type names, in the order they were declared. */
	readonly types: readonly U['type'][];
}
