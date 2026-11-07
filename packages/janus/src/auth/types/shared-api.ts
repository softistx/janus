/**
 * What every configuration answers, whatever its user types.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { Authenticated, Principal, RequestLike, Session } from './session';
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
