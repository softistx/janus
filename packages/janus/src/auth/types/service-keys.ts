/** Service keys as application code sees them: what `apiKeys.createService` takes and the methods beside it. */

import type { CursorPage } from '../../pagination/cursor-page';
import type { Duration } from '../../time/duration';
import type { ApiKeyBound } from '../port/types/api-keys';
import type { ApiKey, ApiKeyPage, CreatedApiKey } from './api-keys';
import type { Principal } from './session';

/** What `apiKeys.createService` takes. */
export type CreateServiceKeyInput<Lifetime extends string | number> =
	CreateServiceKeyBase &
		(
			| {
					/** One of `apiKeys.lifetimes`; `'never'` only when the configuration lists it. Not with `expiresAt`. */
					readonly lifetime: Lifetime;
					readonly expiresAt?: never;
			  }
			| {
					/**
					 * The exact instant the key stops working, in place of a lifetime:
					 * a valid `Date` after now (`API_KEY_INVALID`, `field: 'expiresAt'`
					 * otherwise). Janus sets no window; the application checks its own
					 * minimum and maximum. Not with `lifetime`.
					 */
					readonly expiresAt: Date;
					readonly lifetime?: never;
			  }
		);

/** The fields of {@link CreateServiceKeyInput} besides how the key ends. */
export interface CreateServiceKeyBase {
	readonly name: string;
	/** The object the key belongs to: answered as `principal.bound`. */
	readonly owner: ApiKeyBound;
	/** What the key may do: 1 to 32 distinct scope tokens, as {@link CreateApiKeyInput.scopes}. A service key is never unscoped. */
	readonly scopes: readonly string[];
	/**
	 * Free-form JSON stored on the key and answered as `apiKey.details`
	 * (allowed domains, a label…): a plain object of at most 4000 characters
	 * once serialised. Janus never reads it.
	 */
	readonly details?: Readonly<Record<string, unknown>>;
}

/**
 * A privileged server-side caller of `apiKeys.createServiceAsSystem`: an
 * operator command, a provisioning job. It is no member and holds no
 * session; the application vouches for it by being the one that calls.
 */
export interface SystemPrincipal {
	/** Who is acting (`'cli:provision'`, an operator's name): 1 to 200 characters, shown to `service.authorize` as `user.id`. */
	readonly actor: string;
}

/** What `apiKeys.updateOwned` changes; a field left out stays as it is. */
export interface UpdateServiceKeyInput {
	/** The new name, 1 to 100 characters once trimmed. */
	readonly name?: string;
	/** The new scopes, as {@link CreateServiceKeyInput.scopes}; they replace the old ones whole. */
	readonly scopes?: readonly string[];
	/** The new details, as {@link CreateServiceKeyInput.details}; they replace the old object whole. */
	readonly details?: Readonly<Record<string, unknown>>;
}

/**
 * What `apiKeys.rotateOwned` takes. The optional `name`, `scopes` and
 * `details` are what the new key holds instead of the old key's, so a key
 * can be edited and regenerated in one call; the old key keeps its own
 * settings until its grace period ends.
 */
export type RotateServiceKeyInput<Lifetime extends string | number> =
	RotateServiceKeyBase &
		(
			| {
					/** The new key's lifetime: one of `apiKeys.lifetimes`, `'never'` only when the configuration lists it. */
					readonly lifetime: Lifetime;
					readonly expiresAt?: never;
			  }
			| {
					/** The new key's exact expiry, as {@link CreateServiceKeyInput}'s `expiresAt`. */
					readonly expiresAt: Date;
					readonly lifetime?: never;
			  }
			| {
					/** Neither: the new key ends when the old one would have (an exact expiry is kept, a never-expiring key stays so, and is refused unless `apiKeys.lifetimes` lists `'never'`). */
					readonly lifetime?: never;
					readonly expiresAt?: never;
			  }
		);

/** The fields of {@link RotateServiceKeyInput} besides how the key ends. */
export interface RotateServiceKeyBase extends UpdateServiceKeyInput {
	/**
	 * How long the old token keeps working: a duration (`'1h'`), or `0` (the
	 * default) to revoke it at once. The old key ends at the sooner of its own
	 * expiry and now plus the grace period.
	 */
	readonly grace?: Duration;
}

/** What `apiKeys.rotateOwned` answers. */
export interface RotatedServiceKey {
	/** The new key. */
	readonly apiKey: ApiKey;
	/** Its token, answered once. */
	readonly token: string;
	/** The old key as it now stands: `replacedBy` set, its expiry shortened (or revoked when there is no grace). */
	readonly previous: ApiKey;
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
		 * Creates a service key for `input.owner` from the server, with no
		 * member and no session: the caller is a {@link SystemPrincipal}. The
		 * key is the same as `createService` makes (no user, `userId: null`).
		 *
		 * Everything else still applies: the input checks (`API_KEY_INVALID`,
		 * 400, `field`: also `'actor'` for a caller that is not a string of 1 to
		 * 200 characters), then `service.authorizeSystem` (`API_KEY_REFUSED`, 403,
		 * when it answers `false` or is not configured; the refusal has no
		 * `userId`), then `service.maxActive` (`API_KEY_LIMIT`, 409). The member
		 * `authorize` hook is never called. No fresh proof, creator or session
		 * check, and no event. Never reachable from a request: call it from
		 * trusted server code only.
		 */
		createServiceAsSystem(
			system: SystemPrincipal,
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

		/**
		 * Edits the name, scopes or details of one standing service key of
		 * `owner`. Only the fields given change; none given writes nothing.
		 *
		 * Behind the same fresh proof, creator checks and `service.authorize`
		 * (called with the key's resulting scopes) as `createService`.
		 * `NOT_FOUND` for an id that is no service key of that owner;
		 * `API_KEY_NOT_STANDING` (409) for a revoked, lapsed or replaced key;
		 * `API_KEY_INVALID` (400, `field`) for a bad value. Needs a store with
		 * the `update` capability (`TypeError` otherwise).
		 */
		updateOwned(
			current: Principal<U>,
			owner: ApiKeyBound,
			id: string,
			input: UpdateServiceKeyInput,
		): Promise<ApiKey>;

		/**
		 * Replaces one standing service key of `owner` with a new one, as
		 * `createService` makes it (same owner, and the same name, scopes and
		 * details unless `input` overrides them), and answers the new token once.
		 * The old key ends at the sooner of its expiry and now plus
		 * `input.grace`, or is revoked at once when there is no grace; it is
		 * marked `replacedBy` and no longer counts against `service.maxActive`.
		 *
		 * The new key is inserted first, so a failure leaves the old key
		 * untouched and the new one revoked. The same checks as `createService`
		 * and `updateOwned` apply. `API_KEY_NOT_STANDING` (409) for a key
		 * already revoked, lapsed or replaced (a racing rotation wins once).
		 */
		rotateOwned(
			current: Principal<U>,
			owner: ApiKeyBound,
			id: string,
			input: RotateServiceKeyInput<Lifetime>,
		): Promise<RotatedServiceKey>;
	};
}
