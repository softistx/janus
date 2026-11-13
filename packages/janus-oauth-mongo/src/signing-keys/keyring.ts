const KEY_BYTES = 32;

/** The master key checked: 32 bytes (AES-256), or a `TypeError` saying what was passed. `name` is how the message calls the key (`encryptionKey`, or `encryptionKey[1]` in a list). */
export function assertEncryptionKey(
	key: unknown,
	where = 'createMongoSigningKeys',
	name = 'encryptionKey',
): asserts key is Uint8Array {
	if (!(key instanceof Uint8Array)) {
		throw new TypeError(
			`${where}: ${name} must be a Uint8Array of ${KEY_BYTES} bytes (got ${key === null ? 'null' : typeof key})`,
		);
	}
	if (key.byteLength !== KEY_BYTES) {
		throw new TypeError(
			`${where}: ${name} must be ${KEY_BYTES} bytes for AES-256-GCM (got ${key.byteLength})`,
		);
	}
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
	a.byteLength === b.byteLength && a.every((byte, i) => byte === b[i]);

/**
 * The `encryptionKey` option as a keyring: a single key is a list of one. A
 * list must be non-empty, hold 32-byte keys only and no key twice (compared by
 * bytes); a message names the entry (`encryptionKey[1]`) and never a byte.
 */
export function parseKeyring(
	encryptionKey: unknown,
	where: string,
): readonly Uint8Array[] {
	if (!Array.isArray(encryptionKey)) {
		assertEncryptionKey(encryptionKey, where);
		return [encryptionKey];
	}
	if (encryptionKey.length === 0) {
		throw new TypeError(
			`${where}: encryptionKey must hold at least one key (got an empty list)`,
		);
	}
	const keys: Uint8Array[] = [];
	// By index, not forEach: a hole in the list is visited and refused too.
	for (let index = 0; index < encryptionKey.length; index++) {
		const key: unknown = encryptionKey[index];
		assertEncryptionKey(key, where, `encryptionKey[${index}]`);
		const twin = keys.findIndex((seen) => sameBytes(seen, key));
		if (twin !== -1) {
			throw new TypeError(
				`${where}: encryptionKey[${index}] is the same key as encryptionKey[${twin}]`,
			);
		}
		keys.push(key);
	}
	return keys;
}
