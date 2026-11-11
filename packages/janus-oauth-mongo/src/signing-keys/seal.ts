import type { PrivateJwk } from '@softistx/janus-oauth';

/** A private JWK, encrypted: base64url `iv` and `data` (ciphertext followed by the GCM tag). */
export interface Sealed {
	readonly iv: string;
	readonly data: string;
}

const IV_BYTES = 12;
const KEY_BYTES = 32;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64Url = (bytes: Uint8Array): string =>
	Buffer.from(bytes).toString('base64url');
const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> => {
	const buffer = Buffer.from(text, 'base64url');
	return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
};

/** The master key checked: 32 bytes (AES-256), or a `TypeError` saying what was passed. */
export function assertEncryptionKey(
	key: unknown,
	where = 'createMongoSigningKeys',
): asserts key is Uint8Array {
	if (!(key instanceof Uint8Array)) {
		throw new TypeError(
			`${where}: encryptionKey must be a Uint8Array of ${KEY_BYTES} bytes (got ${key === null ? 'null' : typeof key})`,
		);
	}
	if (key.byteLength !== KEY_BYTES) {
		throw new TypeError(
			`${where}: encryptionKey must be ${KEY_BYTES} bytes for AES-256-GCM (got ${key.byteLength})`,
		);
	}
}

/** Encrypts and decrypts private JWKs with one AES-256-GCM master key; the record's partition and `kid` are the additional data, so a ciphertext moved to another record does not open. */
export interface Sealer {
	seal(jwk: PrivateJwk, partition: string, kid: string): Promise<Sealed>;
	open(sealed: Sealed, partition: string, kid: string): Promise<PrivateJwk>;
}

export function createSealer(encryptionKey: Uint8Array): Sealer {
	// Copied, so the caller zeroing its buffer later does not break the store.
	const raw = new Uint8Array(encryptionKey);
	let imported: Promise<CryptoKey> | undefined;
	const key = (): Promise<CryptoKey> => {
		imported ??= crypto.subtle
			.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
			.catch((error) => {
				imported = undefined;
				throw error;
			});
		return imported;
	};
	const aad = (partition: string, kid: string) =>
		encoder.encode(JSON.stringify([partition, kid]));

	return {
		async seal(jwk, partition, kid) {
			const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
			const data = await crypto.subtle.encrypt(
				{ name: 'AES-GCM', iv, additionalData: aad(partition, kid) },
				await key(),
				encoder.encode(JSON.stringify(jwk)),
			);
			return { iv: toBase64Url(iv), data: toBase64Url(new Uint8Array(data)) };
		},
		async open(sealed, partition, kid) {
			const plain = await crypto.subtle.decrypt(
				{
					name: 'AES-GCM',
					iv: fromBase64Url(sealed.iv),
					additionalData: aad(partition, kid),
				},
				await key(),
				fromBase64Url(sealed.data),
			);
			return JSON.parse(decoder.decode(plain)) as PrivateJwk;
		},
	};
}
