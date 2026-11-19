/** Service keys as application code sees them: what `apiKeys.createService` takes and the methods beside it. */

import type { CursorPage } from '../../pagination/cursor-page';
import type { ApiKeyBound } from '../port/types/api-keys';
import type { ApiKey, ApiKeyPage, CreatedApiKey } from './api-keys';
import type { Principal } from './session';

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
