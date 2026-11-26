/** The optional capability `update` of the API key port: the patch it writes and its method. */

import type { ApiKeyId, ApiKeyRecord } from './api-keys';

/**
 * What `updateApiKey` writes: only the fields present. `details` replaces the
 * whole object, and `replacedBy` is written once.
 */
export interface ApiKeyPatch {
	readonly name?: string;
	readonly scopes?: readonly string[];
	readonly details?: Readonly<Record<string, unknown>>;
	readonly expiresAt?: Date;
	readonly replacedBy?: ApiKeyId;
	readonly expiryNotifiedAt?: Date;
}

/** The optional capability `update`: one method. */
export interface ApiKeyUpdateMethods {
	/**
	 * **Optional capability `update`**: writes the fields of `patch` that are
	 * present, in one atomic step, **only while the key exists and is not
	 * revoked and not replaced**, and answers the key as stored afterwards. `null`
	 * when there is no such key, when it is revoked, or when it already has a
	 * `replacedBy` (a key is replaced once, and an edit cannot land on a replaced
	 * key: of concurrent calls that replace it, exactly one writes, and nothing
	 * of a refused patch is written, for every patch). A
	 * `replacedBy` is never removed. An empty patch writes nothing and answers
	 * the key, or `null` for a revoked, replaced or missing one. A store without
	 * `bound` is never handed `scopes` or `details`.
	 */
	updateApiKey(id: ApiKeyId, patch: ApiKeyPatch): Promise<ApiKeyRecord | null>;
}
