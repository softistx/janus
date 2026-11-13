import type { PrivateJwk } from '@softistx/janus-oauth';

/** A private JWK, encrypted: base64url `iv` and `data` (ciphertext followed by the GCM tag). */
export interface Sealed {
	readonly iv: string;
	readonly data: string;
}

const IV_BYTES = 12;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64Url = (bytes: Uint8Array): string =>
	Buffer.from(bytes).toString('base64url');
const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> => {
	const buffer = Buffer.from(text, 'base64url');
	return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
};

/** Encrypts and decrypts private JWKs with an AES-256-GCM keyring: `seal` uses the first key, `open` tries them in order. The record's partition and `kid` are the additional data, so a ciphertext moved to another record does not open. */
export interface Sealer {
	seal(jwk: PrivateJwk, partition: string, kid: string): Promise<Sealed>;
	open(sealed: Sealed, partition: string, kid: string): Promise<PrivateJwk>;
	/** Like `open`, and says which key (its index in the keyring) opened the record. */
	openWith(
		sealed: Sealed,
		partition: string,
		kid: string,
	): Promise<{ readonly jwk: PrivateJwk; readonly index: number }>;
}

/** `keys` is a validated keyring (see `keyring.ts`); the buffers are copied, so the caller zeroing its own later does not break the store. */
export function createSealer(keys: readonly Uint8Array[]): Sealer {
	const raws = keys.map((key) => new Uint8Array(key));
	const imported: (Promise<CryptoKey> | undefined)[] = raws.map(
		() => undefined,
	);
	const key = (index: number): Promise<CryptoKey> => {
		imported[index] ??= crypto.subtle
			.importKey(
				'raw',
				raws[index] as Uint8Array<ArrayBuffer>,
				'AES-GCM',
				false,
				['encrypt', 'decrypt'],
			)
			.catch((error) => {
				imported[index] = undefined;
				throw error;
			});
		return imported[index] as Promise<CryptoKey>;
	};
	const aad = (partition: string, kid: string) =>
		encoder.encode(JSON.stringify([partition, kid]));

	const openWith: Sealer['openWith'] = async (sealed, partition, kid) => {
		const params = {
			name: 'AES-GCM',
			iv: fromBase64Url(sealed.iv),
			additionalData: aad(partition, kid),
		};
		const data = fromBase64Url(sealed.data);
		let last: unknown;
		for (let index = 0; index < raws.length; index++) {
			const cryptoKey = await key(index);
			let plain: ArrayBuffer;
			try {
				plain = await crypto.subtle.decrypt(params, cryptoKey, data);
			} catch (error) {
				// An authentication failure: this is not the key that sealed it.
				// Anything else (a bad IV, a runtime fault) is not a reason to try on.
				if (!(error instanceof DOMException && error.name === 'OperationError'))
					throw error;
				last = error;
				continue;
			}
			return {
				jwk: JSON.parse(decoder.decode(plain)) as PrivateJwk,
				index,
			};
		}
		throw last;
	};

	return {
		async seal(jwk, partition, kid) {
			const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
			const data = await crypto.subtle.encrypt(
				{ name: 'AES-GCM', iv, additionalData: aad(partition, kid) },
				await key(0),
				encoder.encode(JSON.stringify(jwk)),
			);
			return { iv: toBase64Url(iv), data: toBase64Url(new Uint8Array(data)) };
		},
		async open(sealed, partition, kid) {
			return (await openWith(sealed, partition, kid)).jwk;
		},
		openWith,
	};
}
