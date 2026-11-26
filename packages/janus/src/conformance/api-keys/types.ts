import type { ApiKeyStore } from '../../auth/port/types';

/** A method of the API key store. */
export type ApiKeyMethod = keyof ApiKeyStore & string;

/** How the suite makes one API key store method fail, for the outage cases. */
export interface ApiKeyFaults {
	/**
	 * Fails `method`, and only it: the other methods keep answering, because
	 * the outage cases read the store back to prove a rejected write changed
	 * nothing.
	 */
	fail(method: ApiKeyMethod): Promise<void>;
}

export interface OpenedApiKeys {
	/** Empty: every case writes what it reads. */
	readonly store: ApiKeyStore;
	readonly faults?: ApiKeyFaults;
	close?(): Promise<void>;
}

export interface ApiKeyHarness {
	/** Called once per case, so no case sees another's keys. */
	open(): Promise<OpenedApiKeys>;
}

export interface ApiKeyContext {
	readonly store: ApiKeyStore;
	readonly faults: ApiKeyFaults | null;
}

/**
 * What a case needs beyond the required methods: the harness's `faults`, or
 * one of the store's optional capabilities — `bound` (`listBoundApiKeys` and
 * `revokeBoundApiKeys`) or `expiryNotice` (`listExpiringApiKeys` and
 * `markApiKeyExpiryNotified`) or `update` (`updateApiKey`). A store without it skips the case, with the
 * reason.
 */
export type ApiKeyNeed =
	| 'faults'
	| 'bound'
	| 'userBound'
	| 'expiryNotice'
	| 'update';

export interface ApiKeyCase {
	readonly id: string;
	readonly group: 'apiKeys' | 'outage';
	readonly name: string;
	readonly needs?: ApiKeyNeed | readonly ApiKeyNeed[];
	run(context: ApiKeyContext): Promise<void>;
}
