import { describe, expect, it } from 'bun:test';
import { parseKeyring } from './keyring';
import { createSealer } from './seal';

const key = () => crypto.getRandomValues(new Uint8Array(32));
const jwk = { kty: 'oct', k: 'secret' } as never;

describe('parseKeyring', () => {
	it('takes one key as a list of one, and a list as it is', () => {
		const a = key();
		const b = key();
		expect(parseKeyring(a, 'w')).toEqual([a]);
		expect(parseKeyring([a, b], 'w')).toEqual([a, b]);
	});

	it('refuses an empty list', () => {
		expect(() => parseKeyring([], 'w')).toThrow(
			'w: encryptionKey must hold at least one key (got an empty list)',
		);
	});

	it('names the entry of the wrong length', () => {
		expect(() => parseKeyring([key(), new Uint8Array(16)], 'w')).toThrow(
			'w: encryptionKey[1] must be 32 bytes for AES-256-GCM (got 16)',
		);
		expect(() => parseKeyring([key(), 'x'], 'w')).toThrow(
			'w: encryptionKey[1] must be a Uint8Array of 32 bytes (got string)',
		);
	});

	it('refuses a hole in the list, by index', () => {
		expect(() => parseKeyring(new Array(1), 'w')).toThrow(
			'w: encryptionKey[0] must be a Uint8Array of 32 bytes (got undefined)',
		);
		// biome-ignore lint/suspicious/noSparseArray: the hole is the case
		expect(() => parseKeyring([, key()], 'w')).toThrow(
			'w: encryptionKey[0] must be a Uint8Array of 32 bytes (got undefined)',
		);
	});

	it('refuses a key twice, compared by bytes', () => {
		const a = key();
		expect(() => parseKeyring([a, key(), new Uint8Array(a)], 'w')).toThrow(
			'w: encryptionKey[2] is the same key as encryptionKey[0]',
		);
	});
});

describe('createSealer over a keyring', () => {
	it('seals under the first key and opens with any, naming the index', async () => {
		const [a, b] = [key(), key()];
		const old = await createSealer([b]).seal(jwk, 'p', 'k');
		const ring = createSealer([a, b]);
		expect(await ring.openWith(old, 'p', 'k')).toEqual({ jwk, index: 1 });
		const fresh = await ring.seal(jwk, 'p', 'k');
		expect(await ring.openWith(fresh, 'p', 'k')).toEqual({ jwk, index: 0 });
		expect(await createSealer([a]).open(fresh, 'p', 'k')).toEqual(jwk);
	});

	it('throws when no key opens it', async () => {
		const sealed = await createSealer([key()]).seal(jwk, 'p', 'k');
		const error = await createSealer([key(), key()])
			.open(sealed, 'p', 'k')
			.catch((caught: unknown) => caught);
		expect((error as Error).name).toBe('OperationError');
	});

	it('does not try the next key when the first opens a plaintext that is not JSON', async () => {
		const [a, b] = [key(), key()];
		const imported = await crypto.subtle.importKey('raw', a, 'AES-GCM', false, [
			'encrypt',
		]);
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const data = await crypto.subtle.encrypt(
			{
				name: 'AES-GCM',
				iv,
				additionalData: new TextEncoder().encode(JSON.stringify(['p', 'k'])),
			},
			imported,
			new TextEncoder().encode('not json'),
		);
		const sealed = {
			iv: Buffer.from(iv).toString('base64url'),
			data: Buffer.from(data).toString('base64url'),
		};
		await expect(
			createSealer([a, b]).open(sealed, 'p', 'k'),
		).rejects.toBeInstanceOf(SyntaxError);
	});

	it('propagates an error that is not an authentication failure', async () => {
		const sealer = createSealer([key(), key()]);
		const sealed = await createSealer([key()]).seal(jwk, 'p', 'k');
		const real = crypto.subtle.decrypt;
		let calls = 0;
		crypto.subtle.decrypt = (async () => {
			calls++;
			throw new TypeError('a runtime fault');
		}) as never;
		try {
			await expect(sealer.open(sealed, 'p', 'k')).rejects.toThrow(
				'a runtime fault',
			);
			expect(calls).toBe(1);
		} finally {
			crypto.subtle.decrypt = real;
		}
	});

	it('copies the caller buffers', async () => {
		const a = key();
		const sealer = createSealer([a]);
		a.fill(0);
		const sealed = await sealer.seal(jwk, 'p', 'k');
		expect(await sealer.open(sealed, 'p', 'k')).toEqual(jwk);
	});
});
