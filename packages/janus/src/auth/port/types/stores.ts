/**
 * The three stores together: what `janus()` takes, and what `assertStores`
 * reports about them.
 *
 * Part of the store port; the rules every implementation keeps are in
 * `./index`.
 */

import type { PasskeyStore } from './passkeys';
import type { SessionStore } from './sessions';
import type { SocialLinkStore } from './social-links';
import type { TokenStore } from './tokens';
import type { UserStore } from './users';

/**
 * The stores `janus()` takes: three required, and two optional slots, `socialLinks` and `passkeys`.
 *
 * Each slot may come from a different adapter. That is the point of the seam:
 * `@softistx/janus-redis` can serve `sessions` and `tokens` while
 * `@softistx/janus-mongo` serves `users`.
 */
export interface JanusStores {
	readonly users: UserStore;
	readonly sessions: SessionStore;
	readonly tokens: TokenStore;
	/**
	 * **Optional.** The linked social accounts, needed only by an application
	 * that configures `social` on a user type: `janus()` throws a `TypeError`
	 * naming the type when it does and this slot is absent.
	 */
	readonly socialLinks?: SocialLinkStore;
	/**
	 * **Optional.** The WebAuthn credentials (passkeys) of the users, needed
	 * only by an application that enables passkeys.
	 */
	readonly passkeys?: PasskeyStore;
}

/** What `assertStores` found beyond the required methods. */
export interface StoreCapabilities {
	/** Whether `sessions.deleteExpiredSessions` is implemented. */
	readonly collectExpired: boolean;
	/** Whether `tokens.deleteExpiredTokens` is implemented. */
	readonly collectExpiredTokens: boolean;
	/**
	 * Whether `users.findUsers` is implemented: `findMany` answers in one query
	 * when it is, and with `findUser`, a few ids at a time, when it is not.
	 */
	readonly findUsers: boolean;
	/** Whether `users.phoneProof` is `true`: the store keeps `phoneVerifiedAt`. */
	readonly phoneProof: boolean;
}
