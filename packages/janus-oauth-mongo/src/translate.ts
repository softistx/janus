import { JanusError, StoreFailure } from '@softistx/janus';

/**
 * **The driver's errors, as the port's.** One file, and one default.
 *
 * | What happens | Becomes |
 * | --- | --- |
 * | A duplicate key on `_id` of an insert | nothing — the insert is a retry and writes nothing |
 * | A duplicate key on `_id` or `userCodeHash` of a device authorization insert | **`false`** — the port's "already held", nothing written |
 * | A duplicate key anywhere else | **`StoreFailure`**: an index this adapter never meant to collide on is a bug |
 * | A `$jsonSchema` validation failure (121) | **`StoreFailure`** |
 * | Anything else, absolutely | `StoreFailure`, with the driver error as `cause` |
 *
 * **The default is a failure, not an absence**: nothing here answers `null`,
 * `false`, `0` or `absent` for an error, which is the port's first rule.
 */

/** Runs one port method, and makes every rejection one the port allows. `prefix` names the port in the message. */
export async function run<T>(
	operation: string,
	body: () => Promise<T>,
	prefix = 'oauthStore',
): Promise<T> {
	try {
		return await body();
	} catch (error) {
		if (error instanceof JanusError) throw error;
		throw new StoreFailure(
			`${prefix}.${operation}: the store could not answer`,
			{ operation, cause: error },
		);
	}
}

/** The shape of the driver's `E11000`, as far as this file reads it. */
export interface DuplicateKey {
	readonly code: 11000;
	readonly keyPattern?: Readonly<Record<string, unknown>>;
}

export function isDuplicateKey(error: unknown): error is DuplicateKey {
	return (
		typeof error === 'object' &&
		error !== null &&
		(error as { code?: unknown }).code === 11000
	);
}

/** The duplicate-key error behind a write, `null` when it landed; any other rejection is rethrown. */
export async function duplicateOf(
	write: Promise<unknown>,
): Promise<DuplicateKey | null> {
	try {
		await write;
		return null;
	} catch (error) {
		if (isDuplicateKey(error)) return error;
		throw error;
	}
}

/** A duplicate on an index the adapter never meant to collide on: a bug, reported as one. */
export function unexpectedDuplicate(
	operation: string,
	duplicate: DuplicateKey,
): StoreFailure {
	return new StoreFailure(
		`oauthStore.${operation}: a duplicate key on ${Object.keys(duplicate.keyPattern ?? {}).join(', ') || 'an unknown index'}, which this adapter never writes on purpose`,
		{ operation, cause: duplicate },
	);
}

/** The duplicate is on `_id`, the key of every collection: the insert is a retry. */
export function onId(duplicate: DuplicateKey): boolean {
	const keys = Object.keys(duplicate.keyPattern ?? {});
	return keys.length === 1 && keys[0] === '_id';
}

/** The duplicate is on the grant's `(userId, clientId, resource)` index. */
export function onKey(duplicate: DuplicateKey): boolean {
	return 'userId' in (duplicate.keyPattern ?? {});
}

/** The duplicate is on a key of a device authorization: its `_id` (the device code) or its unique `userCodeHash`. */
export function onDeviceCode(duplicate: DuplicateKey): boolean {
	const keys = Object.keys(duplicate.keyPattern ?? {});
	return keys.includes('_id') || keys.includes('userCodeHash');
}
