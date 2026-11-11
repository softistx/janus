import type { SigningKeyStore, SigningKeyStoreMethod } from '../../keys';

export type { SigningKeyStoreMethod };

/** How the suite makes one method fail the way the database fails; see `OAuthStoreFaults`. */
export interface SigningKeyStoreFaults {
	/** From now until the store is closed, every call to `method` fails as the database would. */
	fail(method: SigningKeyStoreMethod): Promise<void>;
}

/** One store, opened for one case. */
export interface OpenedSigningKeyStore {
	/** Empty: every case inserts what it reads. */
	readonly store: SigningKeyStore;
	readonly faults?: SigningKeyStoreFaults;
	/** Called after the case, pass or fail. */
	close?(): Promise<void>;
}

/** Opens a **fresh, empty** store, once per case. */
export interface SigningKeyStoreHarness {
	open(): Promise<OpenedSigningKeyStore>;
}

/** What a case runs against. */
export interface SigningKeyStoreContext {
	readonly store: SigningKeyStore;
	readonly faults: SigningKeyStoreFaults | null;
}

/** One conformance case, as data: `run` throws on failure. */
export interface SigningKeyStoreCase {
	readonly id: string;
	readonly group: 'keys' | 'outage';
	readonly name: string;
	readonly needs?: 'faults';
	run(context: SigningKeyStoreContext): Promise<void>;
}
