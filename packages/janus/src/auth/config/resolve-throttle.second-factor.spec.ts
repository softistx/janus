import { describe, expect, it } from 'bun:test';
import { resolveSecondFactorThrottle } from './resolve-throttle';

/** Resolves from JavaScript: the types would refuse most of these first. */
const resolve = (config: unknown) => () =>
	resolveSecondFactorThrottle(
		config as Parameters<typeof resolveSecondFactorThrottle>[0],
		'janus',
	);

describe('secondFactor.throttle', () => {
	it('is on by default: ten codes per account per fifteen minutes', () => {
		expect(resolve({})()).toEqual({ attempts: 10, windowMs: 900_000 });
		expect(resolve({ throttle: {} })()).toEqual({
			attempts: 10,
			windowMs: 900_000,
		});
	});

	it('takes attempts and a window, and false to count nothing', () => {
		expect(resolve({ throttle: { attempts: 3, window: '1h' } })()).toEqual({
			attempts: 3,
			windowMs: 3_600_000,
		});
		expect(resolve({ throttle: false })()).toBeNull();
	});

	it('refuses what cannot count, naming the option', () => {
		expect(resolve({ throttle: true })).toThrow(
			'janus: secondFactor.throttle must be { attempts, window }, or false to count nothing',
		);
		for (const attempts of [0, -1, 2.5, Number.NaN, '10']) {
			expect(resolve({ throttle: { attempts } })).toThrow(
				'janus: secondFactor.throttle.attempts must be a whole number above zero',
			);
		}
	});
});
