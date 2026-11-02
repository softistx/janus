import type { ApiKeyStore } from './types';

/** The methods an API key store must answer, in the order the port declares them. */
const REQUIRED = [
	'insertApiKey',
	'findApiKey',
	'listUserApiKeys',
	'touchApiKey',
	'revokeApiKey',
	'revokeUserApiKeys',
	'deleteUserApiKeys',
] as const;

/** What `assertApiKeyStore` found beyond the required methods. */
export interface ApiKeyStoreCapabilities {
	/** Whether `deleteExpiredApiKeys` is implemented. */
	readonly collectExpired: boolean;
}

/**
 * Checks that a store answers every method of the {@link ApiKeyStore} port,
 * and reports its optional capability. The net for a JavaScript caller, as
 * `assertStores` is for the three identity stores; a bare `TypeError`, since a
 * missing method can only come from how the application was wired.
 *
 * `where` names the call the consumer wrote, so the sentence says what to fix.
 */
export function assertApiKeyStore(
	store: unknown,
	where: string,
): ApiKeyStoreCapabilities {
	if (typeof store !== 'object' || store === null) {
		throw new TypeError(`${where}: the API key store must be an object`);
	}

	const methods = store as Record<string, unknown>;
	for (const method of REQUIRED) {
		if (typeof methods[method] !== 'function') {
			throw new TypeError(
				`${where}: the API key store has no method ${method}, which the port requires`,
			);
		}
	}

	const found = methods['deleteExpiredApiKeys'];
	if (found !== undefined && typeof found !== 'function') {
		throw new TypeError(
			`${where}: the API key store's deleteExpiredApiKeys must be a function or absent`,
		);
	}
	return { collectExpired: found !== undefined };
}
