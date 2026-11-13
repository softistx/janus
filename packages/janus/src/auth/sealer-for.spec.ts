import { describe, expect, it } from 'bun:test';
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
});
