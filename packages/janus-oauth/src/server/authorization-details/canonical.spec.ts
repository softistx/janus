import { describe, expect, it } from 'bun:test';
import {
	canonicalDetail,
	canonicalJson,
	isDetailSubset,
	uniqueDetails,
} from './canonical';

describe('canonical form of a detail', () => {
	it('sorts keys at every depth and keeps arrays in order', () => {
		expect(canonicalJson({ b: 1, a: { d: [3, 1], c: null } })).toBe(
			'{"a":{"c":null,"d":[3,1]},"b":1}',
		);
	});

	it('is the same for a reordered, re-spaced copy', () => {
		const one = JSON.parse('{"type":"x","a":1,"b":{"c":2,"d":3}}');
		const other = JSON.parse('{ "b": {"d": 3, "c": 2}, "a": 1, "type": "x" }');
		expect(canonicalDetail(one)).toBe(canonicalDetail(other));
	});

	it('differs when an array is reordered', () => {
		expect(canonicalJson({ a: [1, 2] })).not.toBe(canonicalJson({ a: [2, 1] }));
	});

	it('keeps awkward keys as keys, never as the prototype', () => {
		const detail = JSON.parse('{"type":"x","__proto__":{"y":1},"$a.b":0.1}');
		expect(canonicalDetail(detail)).toBe(
			'{"$a.b":0.1,"__proto__":{"y":1},"type":"x"}',
		);
		expect(({} as Record<string, unknown>)['y']).toBeUndefined();
	});

	it('drops a key whose value is undefined, as JSON does', () => {
		expect(canonicalJson({ a: undefined, b: 1 } as never)).toBe('{"b":1}');
	});

	it('refuses a value that is not JSON with a TypeError naming its type', () => {
		class Money {}
		const cases: [unknown, RegExp][] = [
			[new Date(0), /Date/],
			[() => 1, /function/],
			[new Map(), /Map/],
			[new Set(), /Set/],
			[[undefined], /undefined/],
			[1n, /bigint/],
			[Symbol('x'), /symbol/],
			[new Money(), /Money/],
		];
		for (const [value, named] of cases) {
			expect(() => canonicalJson({ a: value } as never)).toThrow(TypeError);
			expect(() => canonicalJson({ a: value } as never)).toThrow(named);
		}
	});
});

describe('subsets and repeats', () => {
	const a = { type: 'x', n: 1 };
	const b = { type: 'x', n: 2 };

	it('removes repeats, compared canonically, keeping the first of each', () => {
		const reordered = JSON.parse('{"n":1,"type":"x"}');
		expect(uniqueDetails([a, b, reordered])).toEqual([a, b]);
	});

	it('is a subset element by element, in canonical form', () => {
		const reordered = JSON.parse('{"n":2,"type":"x"}');
		expect(isDetailSubset([reordered], [a, b])).toBe(true);
		expect(isDetailSubset([], [a])).toBe(true);
		expect(isDetailSubset([{ type: 'x', n: 3 }], [a, b])).toBe(false);
		expect(isDetailSubset([a, b], [a])).toBe(false);
	});

	it('throws a TypeError for a number it cannot write faithfully', () => {
		for (const n of [Infinity, -Infinity, Number.NaN, 2 ** 53, 1e21]) {
			expect(() => canonicalJson({ n })).toThrow(TypeError);
		}
		expect(canonicalJson({ n: Number.MAX_SAFE_INTEGER, f: 0.1 })).toBe(
			'{"f":0.1,"n":9007199254740991}',
		);
	});
});
