/**
 * The shape of what `apiKeys.create` stores beside a key — its `scopes` and
 * its `bound` object — and of the object `listBound` and `revokeAllBound`
 * read. Read from a request, so refused with `API_KEY_INVALID`, never thrown
 * as a `TypeError`.
 */

import { ApiKeyInvalidError } from '../../errors/janus-error';
import { isStorable } from '../../stores/storable';
import type { ApiKeyBound, ApiKeyStore } from '../port/types';

const SCOPES_MAX = 32;
const SCOPE_MAX = 100;
const BOUND_TYPE_MAX = 64;
const BOUND_ID_MAX = 200;

/** A scope token as OAuth writes one: printable ASCII but space, `"` and `\`. */
const SCOPE = /^[\x21\x23-\x5b\x5d-\x7e]+$/;

/** The scopes as stored: `undefined` for none, else 1 to 32 distinct tokens in the order given. */
export function checkScopes(
	scopes: unknown,
	where: string,
): readonly string[] | undefined {
	if (scopes === undefined) return undefined;
	const valid =
		Array.isArray(scopes) &&
		scopes.length >= 1 &&
		scopes.every(
			(scope) =>
				typeof scope === 'string' &&
				scope.length <= SCOPE_MAX &&
				SCOPE.test(scope),
		);
	const distinct = valid ? [...new Set(scopes as string[])] : [];
	if (!valid || distinct.length > SCOPES_MAX) {
		throw new ApiKeyInvalidError(
			`${where}: scopes must be 1 to ${SCOPES_MAX} distinct tokens of 1 to ${SCOPE_MAX} printable characters, with no space, quote or backslash`,
			{ field: 'scopes' },
		);
	}
	return distinct;
}

/** Whether `value` is an object a key can be bound to: a `type` and an `id`, both within their lengths. */
export function isBound(value: unknown): value is ApiKeyBound {
	if (typeof value !== 'object' || value === null) return false;
	const { type, id } = value as Record<string, unknown>;
	return (
		typeof type === 'string' &&
		type.length >= 1 &&
		type.length <= BOUND_TYPE_MAX &&
		isStorable(type) &&
		typeof id === 'string' &&
		id.length >= 1 &&
		id.length <= BOUND_ID_MAX &&
		isStorable(id)
	);
}

/** The bound object as stored — only its `type` and `id` — or `undefined` for none. */
export function checkBound(
	bound: unknown,
	where: string,
): ApiKeyBound | undefined {
	if (bound === undefined) return undefined;
	if (!isBound(bound)) {
		throw new ApiKeyInvalidError(
			`${where}: bound must be { type, id }, a type of 1 to ${BOUND_TYPE_MAX} characters and an id of 1 to ${BOUND_ID_MAX}`,
			{ field: 'bound' },
		);
	}
	return { type: bound.type, id: bound.id };
}

/** The store's `bound` methods, or a `TypeError`: a store without them would drop what binds a key. */
export function boundMethods(keys: ApiKeyStore, where: string) {
	const { listBoundApiKeys, revokeBoundApiKeys } = keys;
	if (listBoundApiKeys === undefined || revokeBoundApiKeys === undefined) {
		throw new TypeError(
			`${where}: the API key store does not implement listBoundApiKeys and revokeBoundApiKeys, so it cannot keep scopes or a bound object`,
		);
	}
	return {
		list: listBoundApiKeys.bind(keys),
		revoke: revokeBoundApiKeys.bind(keys),
	};
}

/** The store's `expiryNotice` methods, or a `TypeError`. */
export function expiryMethods(keys: ApiKeyStore, where: string) {
	const { listExpiringApiKeys, markApiKeyExpiryNotified } = keys;
	if (
		listExpiringApiKeys === undefined ||
		markApiKeyExpiryNotified === undefined
	) {
		throw new TypeError(
			`${where}: the API key store does not implement listExpiringApiKeys and markApiKeyExpiryNotified`,
		);
	}
	return {
		list: listExpiringApiKeys.bind(keys),
		mark: markApiKeyExpiryNotified.bind(keys),
	};
}

/** The store's `update` method, or a `TypeError`: raised before any write. */
export function updateMethod(keys: ApiKeyStore, where: string) {
	const { updateApiKey } = keys;
	if (updateApiKey === undefined) {
		throw new TypeError(
			`${where}: the API key store does not implement updateApiKey (the \`update\` capability)`,
		);
	}
	return updateApiKey.bind(keys);
}
