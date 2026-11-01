/**
 * API keys as application code sees them, and the `apiKeys` surface
 * `janus({ apiKeys })` adds.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { CursorPage } from '../../pagination/cursor-page';
import type { ApiKeyRecord } from '../port/types/api-keys';
import type { Principal } from './session';
import type { UserRef } from './user';

/**
 * An API key, as application code sees it: everything but the secret's hash,
 * with a `hint` to tell keys apart in a list. **The token is never here** —
 * it is shown once, by `create`.
 */
export interface ApiKey extends Omit<ApiKeyRecord, 'secretHash'> {
	/** The start of the token — its prefix and the first characters of its id: `sl_0192ab…`. Safe to display. */
	readonly hint: string;
}

/** A key just created, and the only time its token is available. */
export interface CreatedApiKey {
	readonly apiKey: ApiKey;
	/**
	 * `${prefix}${id}_${secret}`. **Show it to the user once and keep it
	 * nowhere**: only its hash is stored, so a lost token is a new key.
	 */
	readonly token: string;
}

/**
 * The `apiKeys` of an instance configured with `janus({ apiKeys })` — absent
 * from the type without it. `Lifetime` is the configured lifetimes, as written.
 */
export interface ApiKeysApi<
	U extends { readonly type: string },
	Lifetime extends string | number = string | number,
> {
	readonly apiKeys: {
		/**
		 * Creates a key for the user `current` belongs to, and answers its token
		 * once.
		 *
		 * **Behind a fresh proof**: `current.session.authenticatedAt` must be
		 * within `apiKeys.freshWithin` (10 minutes when absent), else
		 * `STEP_UP_REQUIRED` — ask for a step-up and try again. A key can never
		 * be fresh: a key principal is refused with `STEP_UP_REQUIRED` and
		 * `reason: 'apiKey'`. `USER_INACTIVE` for an inactive user, `NOT_FOUND` for
		 * a user gone or of a type `apiKeys.types` leaves out.
		 *
		 * `API_KEY_INVALID` (400, `field`) for a `name` empty or over 100
		 * characters once trimmed, or a `lifetime` not among the configured ones;
		 * `API_KEY_LIMIT` (409, `maxActive`) when the user already holds the most.
		 */
		create(
			current: Principal<U>,
			input: { readonly name: string; readonly lifetime: Lifetime },
		): Promise<CreatedApiKey>;

		/** A user's keys — standing, revoked and lapsed — oldest first. */
		list(
			user: UserRef,
			page?: { readonly limit?: number; readonly after?: string | null },
		): Promise<CursorPage<ApiKey>>;

		/**
		 * Revokes one key; revoking a revoked key is not an error. `NOT_FOUND`
		 * for no such key.
		 *
		 * **Pass `owner` whenever the id came from a request**: a key of
		 * another user is then `NOT_FOUND`, as an unknown one. Without it any
		 * key may be revoked — the administrator's path, never to be called with
		 * an id read from a request.
		 */
		revoke(id: string, options?: { readonly owner?: UserRef }): Promise<void>;

		/** Revokes every standing key of a user and answers how many. */
		revokeAll(user: UserRef): Promise<number>;
	};
}
