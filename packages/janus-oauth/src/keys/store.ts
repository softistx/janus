import type {
	NewSigningKey,
	PublicSigningKey,
	SigningKeyRecord,
} from './types';

/**
 * The port that holds signing keys. **An absence is `null`, `false` or `[]`;
 * a failure throws `StoreFailure`.** Time is passed in. The store holds the
 * private JWK; encrypting it at rest is the adapter's job.
 */
export interface SigningKeyStore {
	/**
	 * Every key still published at `now`: all `current` and `next` keys, and
	 * the `retired` ones whose `publishUntil` is after `now`. Oldest first.
	 */
	findKeys(now: Date): Promise<SigningKeyRecord[]>;
	/**
	 * The `current` key, with its private JWK, as `findKeys(now)` holds it, or
	 * `null` when there is none. A store holds at most one (`insertKey`,
	 * `promote`). Signing reads it: one read, one decryption, where `findKeys`
	 * would decrypt every published key. `now` is passed for symmetry with the
	 * other reads and selects nothing: a `current` key is published and signs
	 * whatever `now`.
	 */
	findCurrentKey(now: Date): Promise<SigningKeyRecord | null>;
	/**
	 * The keys to publish at `now`, as `findKeys` selects them and in its
	 * order, **without the private JWK**: an adapter reads the public fields
	 * only and never decrypts, so it answers even when the master key is lost.
	 * JWT verification and the JWKS endpoint use it, never `findKeys`.
	 */
	findPublicKeys(now: Date): Promise<PublicSigningKey[]>;
	/**
	 * Stores a `current` or `next` key, keeping **at most one `current` and at
	 * most one `next`**. Answers `true` when stored; `false`, writing nothing,
	 * when the `kid` is already held (idempotent under retry) or a key with
	 * the same status is. Of concurrent inserts of one status, exactly one
	 * answers `true`.
	 */
	insertKey(key: NewSigningKey): Promise<boolean>;
	/**
	 * Makes the `next` key `kid` current and retires **every `current` key**,
	 * **all or nothing**: each retired key is published until `publishUntil`.
	 * With no current key it just promotes. Answers `true` when it did,
	 * `false` when `kid` is not a `next` key (absent, or already promoted),
	 * writing nothing. Of concurrent calls on one key, exactly one answers
	 * `true`.
	 */
	promote(kid: string, at: Date, publishUntil: Date): Promise<boolean>;
	/**
	 * Retires a `current` or `next` key, published until `publishUntil`.
	 * Answers `true` when it did, `false` when `kid` is absent or retired.
	 */
	retire(kid: string, at: Date, publishUntil: Date): Promise<boolean>;
}

/** Every method of the port, as a record the compiler checks against `SigningKeyStore`. */
const METHODS = {
	findKeys: true,
	findCurrentKey: true,
	findPublicKeys: true,
	insertKey: true,
	promote: true,
	retire: true,
} as const satisfies Record<keyof SigningKeyStore, true>;

/** A method of the signing-key port, by name. */
export type SigningKeyStoreMethod = keyof typeof METHODS;

export const SIGNING_KEY_STORE_METHODS = Object.keys(
	METHODS,
) as readonly SigningKeyStoreMethod[];

/** The store checked, or a `TypeError` naming the first method it lacks; call it at wiring time. */
export function assertSigningKeyStore(
	store: unknown,
	where = 'signing key store',
): asserts store is SigningKeyStore {
	if (typeof store !== 'object' || store === null) {
		throw new TypeError(`${where}: pass a SigningKeyStore`);
	}
	const missing = SIGNING_KEY_STORE_METHODS.find(
		(method) =>
			typeof (store as Record<string, unknown>)[method] !== 'function',
	);
	if (missing !== undefined) {
		throw new TypeError(`${where}: the store has no ${missing}() method`);
	}
}
