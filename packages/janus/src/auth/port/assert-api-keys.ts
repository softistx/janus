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
	/** Whether `listBoundApiKeys` and `revokeBoundApiKeys` are: the store keeps `scopes` and `bound`. */
	readonly bound: boolean;
	/** Whether `listUserBoundApiKeys` is; it needs `bound`. */
	readonly userBound: boolean;
	/** Whether `listExpiringApiKeys` and `markApiKeyExpiryNotified` are. */
	readonly expiryNotice: boolean;
	/** Whether `updateApiKey` is; it needs `bound`. */
	readonly update: boolean;
}

/** The optional methods that come in pairs: one without the other is a store half written. */
const PAIRS = {
	bound: ['listBoundApiKeys', 'revokeBoundApiKeys'],
	expiryNotice: ['listExpiringApiKeys', 'markApiKeyExpiryNotified'],
} as const;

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

	const has = (method: string): boolean => {
		const found = methods[method];
		if (found !== undefined && typeof found !== 'function') {
			throw new TypeError(
				`${where}: the API key store's ${method} must be a function or absent`,
			);
		}
		return found !== undefined;
	};
	const pair = (capability: keyof typeof PAIRS): boolean => {
		const [first, second] = PAIRS[capability];
		const present = [has(first), has(second)];
		if (present[0] !== present[1]) {
			throw new TypeError(
				`${where}: the API key store has ${present[0] ? first : second} without ${present[0] ? second : first}: the ${capability} capability needs both`,
			);
		}
		return present[0] === true;
	};

	const bound = pair('bound');
	const userBound = has('listUserBoundApiKeys');
	if (userBound && !bound) {
		throw new TypeError(
			`${where}: the API key store has listUserBoundApiKeys without the bound capability (listBoundApiKeys and revokeBoundApiKeys): the userBound capability needs it`,
		);
	}

	const update = has('updateApiKey');
	if (update && !bound) {
		throw new TypeError(
			`${where}: the API key store has updateApiKey without the bound capability (listBoundApiKeys and revokeBoundApiKeys): the update capability needs it`,
		);
	}

	return {
		collectExpired: has('deleteExpiredApiKeys'),
		bound,
		userBound,
		expiryNotice: pair('expiryNotice'),
		update,
	};
}
