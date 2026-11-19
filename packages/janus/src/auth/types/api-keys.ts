/**
 * API keys as application code sees them, and the `apiKeys` surface
 * `janus({ apiKeys })` adds.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { Id } from '../../ids/id';
import type { CursorPage } from '../../pagination/cursor-page';
import type { Duration } from '../../time/duration';
import type { ApiKeyBound, ApiKeyRecord } from '../port/types/api-keys';
import type { Principal } from './session';
import type { UserRef } from './user';

/**
 * An API key, as application code sees it: everything but the secret's hash,
 * with a `hint` to tell keys apart in a list. **The token is never here** —
 * it is shown once, by `create`.
 */
export interface ApiKey
	extends Omit<
		ApiKeyRecord,
		'secretHash' | 'scopes' | 'bound' | 'expiryNotifiedAt' | 'details'
	> {
	/** The start of the token — its prefix and the first characters of its id: `sl_0192ab…`. Safe to display. */
	readonly hint: string;
	/** What the key may do, as given to `create`; `null` for a key created without `scopes`. */
	readonly scopes: readonly string[] | null;
	/** The object the key is bound to, as given to `create`; `null` for an unbound key. */
	readonly bound: ApiKeyBound | null;
	/** What the application attached to a service key; `null` for none. */
	readonly details: Readonly<Record<string, unknown>> | null;
	/** When `markExpiryNotified` recorded the notice; `null` until then. */
	readonly expiryNotifiedAt: Date | null;
}

/**
 * A key a user holds: `userId` is set and `expiresAt` is a date. What
 * `create`, `list`, `expiring` and a user's key principal answer. A service
 * key (`userId: null`, perhaps `expiresAt: null`) is an {@link ApiKey} only.
 */
export type UserApiKey = ApiKey & {
	readonly userId: Id;
	readonly expiresAt: Date;
};

/** What `apiKeys.create` takes. */
export interface CreateApiKeyInput<Lifetime extends string | number> {
	readonly name: string;
	readonly lifetime: Lifetime;
	/**
	 * What the key may do (`['mcp:read']`), stored on the key and answered as
	 * `principal.scopes`. **Janus never enforces them**: the application checks
	 * them where it serves the request. Absent, the key is unscoped and
	 * `principal.scopes` is `null`. 1 to 32 distinct scope tokens of 1 to 100
	 * printable ASCII characters, no space, `"` or `\`; a repeat is dropped.
	 */
	readonly scopes?: readonly string[];
	/**
	 * The one object the key acts in, answered as `principal.bound`. **Janus
	 * never enforces it either**: the application pins the request to it.
	 * Absent, the key is unbound and `principal.bound` is `null`.
	 */
	readonly bound?: ApiKeyBound;
}

/** A page request of `list`, `listBound` and `expiring`. */
export interface ApiKeyPage {
	readonly limit?: number;
	readonly after?: string | null;
}

/** The options of `list`: a page, and optionally the bound object to filter on. */
export interface ApiKeyListOptions extends ApiKeyPage {
	/**
	 * Absent: all the user's keys. An object: only the keys bound to it. `null`:
	 * only the unbound keys. A value that is no bound shape has an empty page.
	 * Given, it needs a store with the `bound` capability (a `TypeError`
	 * otherwise); the `userBound` capability makes it one read, else the core
	 * reads the user's keys 100 at a time and filters them.
	 */
	readonly bound?: ApiKeyBound | null;
}

/** A key just created, and the only time its token is available. */
export interface CreatedApiKey<K extends ApiKey = UserApiKey> {
	readonly apiKey: K;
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
		 * characters once trimmed, a `lifetime` not among the configured ones,
		 * `scopes` or `bound` not shaped as {@link CreateApiKeyInput} says;
		 * `API_KEY_LIMIT` (409, `maxActive`) when the user already holds the most.
		 * A `TypeError` for `scopes` or `bound` on a store without the `bound`
		 * capability, which would drop them.
		 */
		create(
			current: Principal<U>,
			input: CreateApiKeyInput<Exclude<Lifetime, 'never'>>,
		): Promise<CreatedApiKey>;

		/**
		 * A user's keys — standing, revoked and lapsed — oldest first, all of them
		 * or, with `bound`, those bound to one object (`null`: the unbound ones).
		 * `INVALID_CURSOR` for a bad `after`; a `TypeError` for `bound` on a store
		 * without the `bound` capability.
		 */
		list(
			user: UserRef,
			options?: ApiKeyListOptions,
		): Promise<CursorPage<UserApiKey>>;

		/**
		 * One key by id, as `list` answers it, or `null` for none (and for an id
		 * that is no key id, without reading the store). A revoked or lapsed key
		 * is answered as is: `get` does not check validity, `authenticate` does.
		 *
		 * **Pass `owner` whenever the id came from a request**: a key of another
		 * user is then `null`, as an unknown one. Without it any key is answered
		 * — the administrator's path, never to be answered to a request without
		 * checking its `userId`. A store failure throws.
		 */
		get(
			id: string,
			options?: { readonly owner?: UserRef },
		): Promise<ApiKey | null>;

		/**
		 * Every key bound to `object` — whoever holds it, standing, revoked and
		 * lapsed — oldest first: the object owner's view. An `object` that is no
		 * bound shape has an empty page. A `TypeError` on a store without the
		 * `bound` capability.
		 */
		listBound(
			object: ApiKeyBound,
			page?: ApiKeyPage,
		): Promise<CursorPage<ApiKey>>;

		/**
		 * Revokes every standing key of `user` bound to `object` — when the user
		 * leaves it — and answers how many; the user's other keys stand. A
		 * `TypeError` on a store without the `bound` capability.
		 */
		revokeAllBound(user: UserRef, object: ApiKeyBound): Promise<number>;

		/**
		 * The standing keys that lapse within `within` (a duration, `'7d'`) and
		 * whose notice is not recorded yet, oldest first: what a daily sweep
		 * warns about. A `TypeError` for a `within` that is no positive
		 * duration, and on a store without the `expiryNotice` capability.
		 */
		expiring(
			options: { readonly within: Duration } & ApiKeyPage,
		): Promise<CursorPage<UserApiKey>>;

		/**
		 * Records that the key's expiry notice is sent, so the next sweep leaves
		 * it out. `true` when this call recorded it, `false` when it was already
		 * — of concurrent sweeps, exactly one wins, so it can be claimed before
		 * the notice is sent. `NOT_FOUND` for no such key. A `TypeError` on a
		 * store without the `expiryNotice` capability.
		 */
		markExpiryNotified(id: string): Promise<boolean>;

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

/** What `apiKeys.createService` takes. */
export interface CreateServiceKeyInput<Lifetime extends string | number> {
	readonly name: string;
	/** The object the key belongs to: answered as `principal.bound`. */
	readonly owner: ApiKeyBound;
	/** What the key may do: 1 to 32 distinct scope tokens, as {@link CreateApiKeyInput.scopes}. A service key is never unscoped. */
	readonly scopes: readonly string[];
	/** One of `apiKeys.lifetimes`; `'never'` only when the configuration lists it. */
	readonly lifetime: Lifetime;
	/**
	 * Free-form JSON stored on the key and answered as `apiKey.details`
	 * (allowed domains, a label…): a plain object of at most 4000 characters
	 * once serialised. Janus never reads it.
	 */
	readonly details?: Readonly<Record<string, unknown>>;
}

/**
 * The service keys of an instance whose `apiKeys` has a `service` block:
 * keys that belong to an object, outlive their creator and may never expire.
 */
export interface ServiceKeysApi<
	U extends { readonly type: string },
	Lifetime extends string | number = string | number,
> {
	readonly apiKeys: {
		/**
		 * Creates a service key for `input.owner` and answers its token once.
		 * The key has no user (`userId: null`), so it stands when its creator is
		 * deleted, deactivated or leaves the owner.
		 *
		 * Behind the same fresh proof as `create` (`STEP_UP_REQUIRED`, never a
		 * key principal), for an active user whose e-mail is verified, and
		 * behind `apiKeys.service.authorize` (`API_KEY_REFUSED`, 403, when it
		 * answers `false`). `API_KEY_INVALID` (400, `field`) for a bad `name`,
		 * `owner`, `scopes`, `lifetime` or `details`; `API_KEY_LIMIT` (409,
		 * `maxActive`) when the owner already holds `service.maxActive` standing
		 * service keys. No `user.apiKeyCreated` event: the key is no user's.
		 */
		createService(
			current: Principal<U>,
			input: CreateServiceKeyInput<Lifetime>,
		): Promise<CreatedApiKey<ApiKey>>;

		/**
		 * The service keys of `owner` — standing, revoked and lapsed — oldest
		 * first. The keys users hold that are bound to the same object are not
		 * in it; `listBound` lists both.
		 */
		listOwned(
			owner: ApiKeyBound,
			page?: ApiKeyPage,
		): Promise<CursorPage<ApiKey>>;

		/**
		 * Revokes one service key of `owner`; revoking a revoked key is no
		 * error. `NOT_FOUND` for an id that is no service key of that owner, as
		 * for an unknown one.
		 */
		revokeOwned(owner: ApiKeyBound, id: string): Promise<void>;
	};
}
