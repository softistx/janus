import type { Duration } from '../../time/duration';
import type { ApiKeyBound, ApiKeyStore } from '../port/types';

/** What API keys need: their store, a token prefix, and the lifetimes a key may have. */
export interface ApiKeysConfig {
	/** `createMemoryApiKeys()`, or an adapter's. */
	readonly store: ApiKeyStore;
	/**
	 * The start of every token, so a leaked key is recognisable: lowercase
	 * letters and digits, starting with a letter, at most 16 characters, ending
	 * in `_` — `'sl_'`.
	 */
	readonly prefix: string;
	/**
	 * The lifetimes a key may be created with — at least `'1d'` each. **There
	 * is no default and no unlimited key**: the user picks one of these.
	 * `'never'` is the opt-in of **service keys** (it needs `service`): only
	 * `apiKeys.createService` takes it, a user's key never does.
	 */
	readonly lifetimes: readonly [Duration | 'never', ...(Duration | 'never')[]];
	/** The standing keys one user may hold, 1 to 100. `10` when absent. */
	readonly maxActive?: number;
	/** How recently the session must have proved who it is to create a key. `'10m'` when absent. */
	readonly freshWithin?: Duration;
	/** At most one write of `lastUsedAt` per key and per this span. `'1h'` when absent. */
	readonly lastUsedEvery?: Duration;
	/** The user types that may hold keys. Every type when absent. */
	readonly types?: readonly string[];
	/**
	 * Whether `resetPassword.confirm` revokes every key of the user: whoever
	 * had the password may have made keys. `true` when absent; `false` leaves
	 * them. `changePassword` and `signOutEverywhere` never touch keys.
	 */
	readonly revokeOnPasswordReset?: boolean;
	/**
	 * Turns on service keys — `apiKeys.createService`, `listOwned`,
	 * `revokeOwned` — keys that belong to an object, outlive their creator and
	 * may never expire. Absent: no service key can be made.
	 */
	readonly service?: ServiceKeysConfig;
}

/** What service keys need: who may make one, and how many an owner may hold. */
export interface ServiceKeysConfig {
	/**
	 * Called after the session and the user are checked, before anything is
	 * written. `false` refuses with `API_KEY_REFUSED` (403); a throw is thrown
	 * as it is. This is where the application checks that `user` may manage
	 * keys of `owner` and ask for `scopes`.
	 */
	readonly authorize: (request: {
		readonly user: { readonly id: string; readonly type: string };
		readonly owner: ApiKeyBound;
		readonly scopes: readonly string[];
		/**
		 * `true` for `createServiceAsSystem`: `user` is then the caller's
		 * `actor` with type `'system'`, no member of the store. Absent otherwise.
		 */
		readonly system?: true;
	}) => boolean | Promise<boolean>;
	/** The standing service keys one owner may hold, 1 to 100. `10` when absent. */
	readonly maxActive?: number;
	/**
	 * The longest `grace` `apiKeys.rotateOwned` accepts: a duration such as
	 * `'7d'`, which is also the default. A longer grace is refused with
	 * `API_KEY_INVALID` (`field: 'grace'`). A key in grace counts against
	 * `maxActive` until it ends, so live tokens stay at `maxActive` plus the one
	 * being rotated.
	 */
	readonly maxGrace?: Duration;
}
