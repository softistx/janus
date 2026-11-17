import { describe, expect, test } from 'bun:test';
import type { IDToken } from 'oauth4webapi';
import { combineStepUp, holdsStepUp, stepUpClaims } from './step-up';

const asked = (acrValues: string[] | null, maxAge: number | null) => ({
	acrValues,
	maxAge,
});

describe('combineStepUp', () => {
	test('is the request alone when nothing is fixed', () => {
		expect(combineStepUp({}, asked(['mfa', 'hw'], 300))).toEqual({
			acrValues: ['mfa', 'hw'],
			maxAge: 300,
		});
	});

	test('is the fixed values alone for a plain flow', () => {
		expect(combineStepUp({ acrValues: ['mfa'], maxAge: 60 }, null)).toEqual({
			acrValues: ['mfa'],
			maxAge: 60,
		});
		expect(combineStepUp({}, null)).toEqual({
			acrValues: undefined,
			maxAge: undefined,
		});
		expect(combineStepUp({ maxAge: 5 }, asked(['mfa'], null))).toEqual({
			acrValues: ['mfa'],
			maxAge: 5,
		});
	});

	test('keeps the acr values both list, in the request order', () => {
		expect(
			combineStepUp(
				{ acrValues: ['a', 'b', 'c'] },
				asked(['c', 'x', 'a'], null),
			).acrValues,
		).toEqual(['c', 'a']);
	});

	test('lists each shared acr value once', () => {
		expect(
			combineStepUp({ acrValues: ['a'] }, asked(['a', 'a'], null)).acrValues,
		).toEqual(['a']);
	});

	test('takes the smaller max_age', () => {
		expect(combineStepUp({ maxAge: 600 }, asked(null, 300)).maxAge).toBe(300);
		expect(combineStepUp({ maxAge: 60 }, asked(null, 300)).maxAge).toBe(60);
		expect(combineStepUp({ maxAge: 60 }, asked(null, 0)).maxAge).toBe(0);
	});

	test('throws when the acr values share nothing, without naming them', () => {
		const run = () =>
			combineStepUp(
				{ acrValues: ['secret-fixed'] },
				asked(['secret-asked'], null),
			);
		expect(run).toThrow(TypeError);
		expect(run).not.toThrow(/secret-/);
	});
});

describe('stepUpClaims', () => {
	test('reads acr and auth_time', () => {
		expect(
			stepUpClaims({
				acr: 'mfa',
				auth_time: 1_700_000_000,
			} as unknown as IDToken),
		).toEqual({
			acr: 'mfa',
			authTime: new Date(1_700_000_000_000),
		});
	});

	test('leaves out what is missing or malformed', () => {
		const bad = [
			{},
			{ acr: '', auth_time: '1700000000' },
			{ acr: 5, auth_time: Number.NaN },
			{ acr: 'x'.repeat(257), auth_time: Number.POSITIVE_INFINITY },
			{ auth_time: 1e300 },
		];
		for (const claims of bad) {
			expect(stepUpClaims(claims as unknown as IDToken)).toEqual({});
		}
		expect(
			stepUpClaims({ acr: 'x'.repeat(256) } as unknown as IDToken).acr,
		).toHaveLength(256);
	});
});

describe('holdsStepUp', () => {
	const NOW = Date.UTC(2026, 10, 17, 12, 0, 0);
	const at = (ms: number) => ({ auth_time: ms / 1000 }) as unknown as IDToken;

	test('accepts auth_time from now - maxAge - 60 s up to now + 60 s, to the millisecond', () => {
		const maxAge = 300;
		const oldest = NOW - maxAge * 1000 - 60_000;
		expect(holdsStepUp(at(oldest), undefined, maxAge, NOW)).toBe(true);
		expect(holdsStepUp(at(oldest - 1), undefined, maxAge, NOW)).toBe(false);
		expect(holdsStepUp(at(NOW + 60_000), undefined, maxAge, NOW)).toBe(true);
		expect(holdsStepUp(at(NOW + 60_001), undefined, maxAge, NOW)).toBe(false);
	});

	test('maxAge 0 means roughly the last minute', () => {
		expect(holdsStepUp(at(NOW - 60_000), undefined, 0, NOW)).toBe(true);
		expect(holdsStepUp(at(NOW - 60_001), undefined, 0, NOW)).toBe(false);
	});

	test('reads the clock it is given, not Date.now', () => {
		expect(holdsStepUp(at(NOW), undefined, 0, NOW + 3_600_000)).toBe(false);
	});

	test('fails closed on a missing claim', () => {
		expect(holdsStepUp({} as unknown as IDToken, ['mfa'], undefined, NOW)).toBe(
			false,
		);
		expect(holdsStepUp({} as unknown as IDToken, undefined, 300, NOW)).toBe(
			false,
		);
		expect(
			holdsStepUp({} as unknown as IDToken, undefined, undefined, NOW),
		).toBe(true);
		expect(
			holdsStepUp(
				{ acr: 'mfa' } as unknown as IDToken,
				['mfa'],
				undefined,
				NOW,
			),
		).toBe(true);
	});
});
