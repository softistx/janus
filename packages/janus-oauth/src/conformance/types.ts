import type {
	OAuthOptionalStoreMethod,
	OAuthStoreMethod,
} from '../store/methods';
import type { OAuthStore } from '../store/types';

export type { OAuthOptionalStoreMethod, OAuthStoreMethod };

/**
 * How the suite makes one store method fail **the way its database fails**.
 *
 * Optional, and **its absence is reported, never passed over**: without it
 * the outage cases are recorded as skipped, with the reason *"faults not
 * provided: the outage invariant is not proven for this adapter"*.
 */
export interface OAuthStoreFaults {
	/**
	 * From now until the store is closed, every call to `method` fails as the
	 * database would — and only `method`: the others keep answering. Not a
	 * decorator that throws in front of the adapter: that proves the
	 * decorator, not the adapter's translation of a failure.
	 */
	fail(method: OAuthStoreMethod | OAuthOptionalStoreMethod): Promise<void>;
}

/** One store, opened for one case. */
export interface OpenedOAuthStore {
	/** Empty: every case inserts what it reads. */
	readonly store: OAuthStore;
	readonly faults?: OAuthStoreFaults;
	/** Called after the case, pass or fail. */
	close?(): Promise<void>;
}

/**
 * Opens a **fresh, empty** store — once per case, so no case sees another's
 * records.
 */
export interface OAuthStoreHarness {
	open(): Promise<OpenedOAuthStore>;
}

/** What a case runs against. */
export interface OAuthStoreContext {
	readonly store: OAuthStore;
	readonly faults: OAuthStoreFaults | null;
}

/** What a case may need from the harness or the store. */
export type OAuthStoreNeed =
	'faults' | 'device' | 'refreshReuse' | 'chainRevocation';

/**
 * One conformance case, as **data**: `run` throws on failure and resolves on
 * success, so a case runs under `bun test`, vitest, jest, or a plain loop.
 */
export interface OAuthStoreCase {
	/** Stable: `'codes.replay'`. What `skip` names. */
	readonly id: string;
	readonly group:
		| 'clients'
		| 'requests'
		| 'codes'
		| 'grants'
		| 'tokens'
		| 'device'
		| 'outage';
	/** A sentence: what the store must do. */
	readonly name: string;
	/**
	 * What the case cannot run without; absent, it is skipped with a reason:
	 * `faults` the harness's outage faults, `device` the optional device
	 * capability (none of its four methods), `refreshReuse` the optional
	 * `claimRefreshReuse`, `chainRevocation` the optional `revokeTokenChain`; a list
	 * when it needs several.
	 */
	readonly needs?: OAuthStoreNeed | readonly OAuthStoreNeed[];
	run(context: OAuthStoreContext): Promise<void>;
}
