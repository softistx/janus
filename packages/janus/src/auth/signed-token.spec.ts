import { describe, expect, it } from 'bun:test';
import { fixedClock } from '../time/clock';
import { signToken, verifyToken } from './signed-token';

const key = (fill: number) => Buffer.alloc(32, fill).toString('base64');
const k1 = [{ id: 'k1', key: key(1) }];

describe('signToken / verifyToken', () => {
	it('round-trips a payload', () => {
		const clock = fixedClock(1_000_000);
		const token = signToken(
			k1,
			'download',
			{ file: 'a.pdf', n: 2 },
			{ expiresIn: '10m', clock },
		);
		expect(token).toMatch(/^v1\.k1\.[\w-]+\.[\w-]+$/);
		const out = verifyToken(k1, 'download', token, { clock });
		expect(out?.payload).toEqual({ file: 'a.pdf', n: 2 });
		expect(out?.expiresAt.getTime()).toBe(1_000_000 + 600_000);
		expect(out?.keyId).toBe('k1');
		expect(out?.needsResign).toBe(false);
	});

	it('refuses an expired token, at the expiry instant included', () => {
		const clock = fixedClock(0);
		const token = signToken(k1, 'p', 'x', { expiresIn: '1m', clock });
		clock.advance(59_999);
		expect(verifyToken(k1, 'p', token, { clock })?.payload).toBe('x');
		clock.advance(1);
		expect(verifyToken(k1, 'p', token, { clock })).toBeNull();
	});

	it('refuses a tampered payload, signature or shape', () => {
		const clock = fixedClock(0);
		const token = signToken(k1, 'p', { a: 1 }, { expiresIn: '1h', clock });
		const [v, kid, body, sig] = token.split('.') as [
			string,
			string,
			string,
			string,
		];
		const forged = Buffer.from(
			JSON.stringify({ e: 9e15, d: { a: 2 } }),
		).toString('base64url');
		expect(
			verifyToken(k1, 'p', `${v}.${kid}.${forged}.${sig}`, { clock }),
		).toBeNull();
		expect(
			verifyToken(k1, 'p', `${v}.${kid}.${body}.${sig.slice(0, -2)}AA`, {
				clock,
			}),
		).toBeNull();
		// a non-canonical encoding of the same signature (trailing padding)
		expect(
			verifyToken(k1, 'p', `${v}.${kid}.${body}.${sig}=`, { clock }),
		).toBeNull();
		for (const bad of ['', 'nope', 'v1.k1.a', `${token}.x`, 'v2.k1.a.b']) {
			expect(verifyToken(k1, 'p', bad, { clock })).toBeNull();
		}
		expect(
			verifyToken(k1, 'p', undefined as unknown as string, { clock }),
		).toBeNull();
	});

	it('separates purposes and keys', () => {
		const clock = fixedClock(0);
		const token = signToken(k1, 'a', 1, { expiresIn: '1h', clock });
		expect(verifyToken(k1, 'b', token, { clock })).toBeNull();
		const other = [{ id: 'k1', key: key(9) }];
		expect(verifyToken(other, 'a', token, { clock })).toBeNull();
	});

	it('rotates: the first key signs, every key verifies', () => {
		const clock = fixedClock(0);
		const old = signToken(k1, 'p', 'x', { expiresIn: '1h', clock });
		const ring = [{ id: 'k2', key: key(2) }, ...k1];
		const out = verifyToken(ring, 'p', old, { clock });
		expect(out?.keyId).toBe('k1');
		expect(out?.needsResign).toBe(true);
		const fresh = signToken(ring, 'p', 'x', { expiresIn: '1h', clock });
		expect(fresh.startsWith('v1.k2.')).toBe(true);
		expect(verifyToken(ring, 'p', fresh, { clock })?.needsResign).toBe(false);
		// a key dropped from the ring no longer verifies
		expect(
			verifyToken([ring[0] as (typeof ring)[0]], 'p', old, { clock }),
		).toBeNull();
	});

	it('refuses wiring mistakes with a TypeError', () => {
		expect(() => signToken([], 'p', 1, { expiresIn: '1m' })).toThrow(TypeError);
		expect(() => signToken(k1, '', 1, { expiresIn: '1m' })).toThrow(TypeError);
		expect(() => signToken(k1, 'p', 1, { expiresIn: 0 })).toThrow(TypeError);
		expect(() => signToken(k1, 'p', undefined, { expiresIn: '1m' })).toThrow(
			TypeError,
		);
	});
});
