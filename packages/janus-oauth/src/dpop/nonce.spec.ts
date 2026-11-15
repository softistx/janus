import { describe, expect, it } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { createDPoPNonces } from './nonce';

const WINDOW = 5 * 60_000;
const secret = 's3cret';
const issuer = 'https://auth.example.com';

function setup(over: { issuer?: string; secret?: string } = {}) {
	const clock = fixedClock(10 * WINDOW + 1_000);
	return {
		clock,
		nonces: createDPoPNonces({ secret, issuer, ...over, clock }),
	};
}

describe('DPoP nonces', () => {
	it('is stable inside a window and accepts its own nonce', () => {
		const { nonces, clock } = setup();
		const nonce = nonces.current();
		clock.advance(WINDOW - 2_000);
		expect(nonces.current()).toBe(nonce);
		expect(nonces.accepts(nonce)).toBe(true);
	});

	it('changes in the next window and still accepts the previous one', () => {
		const { nonces, clock } = setup();
		const old = nonces.current();
		clock.advance(WINDOW);
		expect(nonces.current()).not.toBe(old);
		expect(nonces.accepts(old)).toBe(true);
		expect(nonces.accepts(nonces.current())).toBe(true);
	});

	it('refuses a nonce two windows old', () => {
		const { nonces, clock } = setup();
		const old = nonces.current();
		clock.advance(2 * WINDOW);
		expect(nonces.accepts(old)).toBe(false);
	});

	it('refuses a nonce from another issuer or another secret', () => {
		const { nonces } = setup();
		const other = setup({ issuer: 'https://other.example.com' }).nonces;
		const wrong = setup({ secret: 'other' }).nonces;
		expect(nonces.accepts(other.current())).toBe(false);
		expect(nonces.accepts(wrong.current())).toBe(false);
	});

	it('refuses an empty, a short and an altered nonce', () => {
		const { nonces } = setup();
		const nonce = nonces.current();
		expect(nonces.accepts('')).toBe(false);
		expect(nonces.accepts(nonce.slice(1))).toBe(false);
		expect(nonces.accepts(`${nonce}x`)).toBe(false);
		expect(
			nonces.accepts(`${nonce.slice(0, -1)}${nonce.endsWith('A') ? 'B' : 'A'}`),
		).toBe(false);
	});

	it('takes a window length', () => {
		const clock = fixedClock(1_000);
		const nonces = createDPoPNonces({ secret, issuer, window: 1_000, clock });
		const first = nonces.current();
		clock.advance(1_000);
		expect(nonces.accepts(first)).toBe(true);
		clock.advance(1_000);
		expect(nonces.accepts(first)).toBe(false);
	});

	it('refuses an empty secret, an empty issuer and a bad window', () => {
		expect(() => createDPoPNonces({ secret: '', issuer })).toThrow(TypeError);
		expect(() => createDPoPNonces({ secret, issuer: '' })).toThrow(TypeError);
		for (const window of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => createDPoPNonces({ secret, issuer, window })).toThrow(
				/window/,
			);
		}
	});
});
