import { describe, expect, it } from 'bun:test';
import { derivedId, seedOf } from './derived';
import { isId, mintedAt } from './id';

const AT = Date.UTC(2024, 4, 6, 7, 8, 9, 10);

describe('derivedId', () => {
	it('is a valid id that reads back its timestamp', () => {
		const id = derivedId(AT, seedOf('janus-import', 'org', 'k1'));

		expect(isId(id)).toBe(true);
		expect(mintedAt(id).getTime()).toBe(AT);
	});

	it('gives the same id for the same timestamp and seed, and another for either changed', () => {
		const seed = seedOf('janus-import', 'org', 'k1');

		expect(derivedId(AT, seed)).toBe(derivedId(AT, seed));
		expect(derivedId(AT + 1, seed)).not.toBe(derivedId(AT, seed));
		expect(derivedId(AT, seedOf('janus-import', 'org', 'k2'))).not.toBe(
			derivedId(AT, seed),
		);
	});

	it('passes isId for a spread of seeds, including the edges of the variant', () => {
		for (let n = 0; n < 500; n += 1) {
			expect(isId(derivedId(AT, seedOf(String(n))))).toBe(true);
		}
		expect(isId(derivedId(0, 'f'.repeat(64)))).toBe(true);
		expect(isId(derivedId(AT, '0'.repeat(64)))).toBe(true);
	});

	it('orders by time first, then by seed, within one millisecond', () => {
		const a = derivedId(AT, 'a'.repeat(64));
		const b = derivedId(AT, 'b'.repeat(64));

		expect(a < b).toBe(true);
		expect(derivedId(AT - 1, 'f'.repeat(64)) < a).toBe(true);
	});
});

describe('seedOf', () => {
	it('tells ("ab", "c") from ("a", "bc")', () => {
		expect(seedOf('ab', 'c')).not.toBe(seedOf('a', 'bc'));
		expect(seedOf('ab', 'c')).toMatch(/^[0-9a-f]{64}$/);
	});
});
