import { describe, expect, it } from 'bun:test';
import { derivedKey } from './derived-keys';
import { sealerFor } from './sealer-for';
import { resolveSealer, seal as sealSecondFactor, unseal } from './sealing';

const key = (fill: number) => Buffer.alloc(32, fill).toString('base64');
const keys = [{ id: 'k1', key: key(1) }];

describe('sealerFor', () => {
	it('round-trips a value bound to its id', () => {
		const s = sealerFor(keys, 'integration-keys');
		const sealed = s.seal('item-1', 'secret ✓');
		expect(sealed).toMatch(/^v1\.k1\.[\w-]+\.[\w-]+$/);
		expect(sealed).not.toContain('secret');
		expect(s.unseal('item-1', sealed)).toBe('secret ✓');
	});

	it('seals the same value differently each time', () => {
		const s = sealerFor(keys, 'p');
		expect(s.seal('a', 'x')).not.toBe(s.seal('a', 'x'));
	});

	it('answers null for another id, a tampered value or garbage', () => {
		const s = sealerFor(keys, 'p');
		const sealed = s.seal('item-1', 'secret');
		expect(s.unseal('item-2', sealed)).toBeNull();
		expect(s.unseal('item-1', `${sealed.slice(0, -2)}AA`)).toBeNull();
		expect(s.unseal('item-1', 'nope')).toBeNull();
		expect(s.unseal('item-1', '')).toBeNull();
		expect(s.unseal('item-1', 'v1.k1.x.y')).toBeNull();
		expect(s.unseal('item-1', undefined as unknown as string)).toBeNull();
	});

	it('separates purposes', () => {
		const a = sealerFor(keys, 'a');
		const b = sealerFor(keys, 'b');
		const sealed = a.seal('id', 'secret');
		expect(b.unseal('id', sealed)).toBeNull();
		expect(a.unseal('id', sealed)).toBe('secret');
	});

	it('never shares a key with the second factor', () => {
		const s = sealerFor(keys, 'totp');
		const raw = resolveSealer(keys, 'test');
		const second = sealSecondFactor(raw, 'secret', 'id');
		expect(s.unseal('id', second)).toBeNull();
		expect(() => unseal(raw, s.seal('id', 'secret'), 'id', 'test')).toThrow(
			TypeError,
		);
	});

	it('rotates by key id: the first seals, every key opens', () => {
		const old = sealerFor(keys, 'p');
		const sealedOld = old.seal('id', 'secret');
		const rotated = sealerFor([{ id: 'k2', key: key(2) }, ...keys], 'p');
		expect(rotated.sealWith).toBe('k2');
		expect(rotated.unseal('id', sealedOld)).toBe('secret');
		expect(rotated.needsReseal(sealedOld)).toBe(true);
		const sealedNew = rotated.seal('id', 'secret');
		expect(sealedNew.startsWith('v1.k2.')).toBe(true);
		expect(rotated.needsReseal(sealedNew)).toBe(false);
		expect(rotated.needsReseal('nope')).toBe(false);
	});

	it('answers null once the sealing key is dropped', () => {
		const sealed = sealerFor(keys, 'p').seal('id', 'secret');
		const next = sealerFor([{ id: 'k2', key: key(2) }], 'p');
		expect(next.unseal('id', sealed)).toBeNull();
	});

	it('refuses an empty purpose and a bad key list', () => {
		expect(() => sealerFor(keys, '')).toThrow(TypeError);
		expect(() => sealerFor([], 'p')).toThrow(TypeError);
		expect(() => sealerFor([{ id: 'k', key: 'short' }], 'p')).toThrow(
			TypeError,
		);
	});

	it('refuses an empty or non-string plaintext and id', () => {
		const s = sealerFor(keys, 'p');
		expect(() => s.seal('id', '')).toThrow(TypeError);
		const call = s.seal as (id: unknown, plaintext: unknown) => string;
		expect(() => call('id', 42)).toThrow(
			'sealerFor: seal(id, plaintext) takes two strings',
		);
		expect(() => call(undefined, 'x')).toThrow(TypeError);
		expect(() => call({ toString: () => 'leak' }, 'x')).toThrow(
			'takes two strings',
		);
	});

	it('refuses badly formed strings and answers null for such an id', () => {
		const s = sealerFor(keys, 'p');
		expect(() => s.seal('a\u0000b', 'x')).toThrow(TypeError);
		expect(() => s.seal('id', 'x\ud800')).toThrow(TypeError);
		expect(() => sealerFor(keys, 'a\u0000')).toThrow(TypeError);
		expect(() => sealerFor(keys, '\ud800')).toThrow(TypeError);
		const sealed = s.seal('id', 'x');
		expect(s.unseal('id\u0000', sealed)).toBeNull();
		expect(s.unseal('\ud800', sealed)).toBeNull();
		expect(s.unseal(7 as unknown as string, sealed)).toBeNull();
	});

	it('takes a purpose of 256 characters and refuses a longer one', () => {
		expect(() => sealerFor(keys, 'a'.repeat(256))).not.toThrow();
		expect(() => sealerFor(keys, 'a'.repeat(257))).toThrow(TypeError);
		expect(() => sealerFor(keys, 'é'.repeat(5000))).toThrow(TypeError);
	});

	it('derives under janus/sealer/v1/<purpose>', () => {
		const s = sealerFor(keys, 'p');
		const raw = resolveSealer(keys, 'test');
		const derived = {
			sealWith: 'k1',
			keys: new Map([
				['k1', derivedKey(raw, 'janus/sealer/v1/p', 'k1') as Buffer],
			]),
		};
		expect(unseal(derived, s.seal('id', 'x'), 'id', 't').plain).toBe('x');
		const old = {
			sealWith: 'k1',
			keys: new Map([['k1', derivedKey(raw, 'sealer:p', 'k1') as Buffer]]),
		};
		expect(() => unseal(old, s.seal('id', 'x'), 'id', 't')).toThrow(TypeError);
	});

	it('never prints an id that may be key material', () => {
		const material = Buffer.alloc(32, 7).toString('base64url');
		expect(material).toHaveLength(43);
		const s = sealerFor(keys, 'p');
		const warnings: string[] = [];
		const original = process.emitWarning;
		process.emitWarning = ((message: string) => {
			warnings.push(message);
		}) as typeof process.emitWarning;
		try {
			expect(s.unseal('id', `v1.${material}.a.b`)).toBeNull();
		} finally {
			process.emitWarning = original;
		}
		expect(warnings).toHaveLength(1);
		expect(warnings[0]).toContain('a key id of 43 characters');
		expect(warnings[0]).not.toContain(material);
	});

	it('warns once per unknown key id, naming the id only', () => {
		const sealed = sealerFor([{ id: 'gone', key: key(9) }], 'p').seal(
			'id',
			'top-secret-value',
		);
		const s = sealerFor(keys, 'p');
		const warnings: { message: string; code: string | undefined }[] = [];
		const original = process.emitWarning;
		process.emitWarning = ((message: string, options?: { code?: string }) => {
			warnings.push({ message, code: options?.code });
		}) as typeof process.emitWarning;
		try {
			expect(s.unseal('id', sealed)).toBeNull();
			expect(s.unseal('id', sealed)).toBeNull();
			expect(s.unseal('id', 'v1.gone2.a.b')).toBeNull();
			expect(s.unseal('id', 'v1.k1.a.b')).toBeNull();
			expect(s.unseal('id', 'garbage')).toBeNull();
		} finally {
			process.emitWarning = original;
		}
		expect(warnings.map((w) => w.code)).toEqual([
			'JANUS_SEALER_UNKNOWN_KEY',
			'JANUS_SEALER_UNKNOWN_KEY',
		]);
		expect(warnings[0]?.message).toContain('"gone"');
		expect(warnings[1]?.message).toContain('"gone2"');
		for (const w of warnings) {
			expect(w.message).not.toContain(sealed);
			expect(w.message).not.toContain('top-secret-value');
		}
	});
});
