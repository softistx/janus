import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { signUpProved } from '../../test/auth';
import { toBase32 } from '../auth/totp';
import { createMemoryStores, fixedClock, janus, scryptHasher } from '../index';
import { totpCode } from './index';

// RFC 6238, appendix B: the SHA-1 seed, and the last six digits of each code.
const SECRET = toBase32(Buffer.from('12345678901234567890'));

describe('totpCode', () => {
	it('answers the codes of RFC 6238, appendix B', () => {
		for (const [seconds, code] of [
			[59, '287082'],
			[1111111109, '081804'],
			[1111111111, '050471'],
			[1234567890, '005924'],
			[2000000000, '279037'],
		] as const) {
			expect(totpCode(SECRET, new Date(seconds * 1000))).toBe(code);
		}
	});

	it('defaults to now, and reads a secret as an app does', () => {
		expect(totpCode(SECRET)).toMatch(/^\d{6}$/);
		const spaced = SECRET.toLowerCase().replace(/(.{4})/g, '$1 ');
		expect(totpCode(`${spaced}====`, new Date(59_000))).toBe('287082');
	});

	it('refuses a secret that is not base32', () => {
		expect(() => totpCode('not base32!')).toThrow(TypeError);
		expect(() => totpCode('not base32!')).toThrow(
			'totpCode: the secret is not base32',
		);
	});

	it('refuses an invalid date with a TypeError naming totpCode', () => {
		expect(() => totpCode(SECRET, new Date(Number.NaN))).toThrow(TypeError);
		expect(() => totpCode(SECRET, new Date(Number.NaN))).toThrow(
			'totpCode: at is not a valid Date',
		);
	});

	it('is accepted by the package itself, at enroll and at sign-in', async () => {
		const clock = fixedClock(Date.UTC(2026, 0, 1));
		const auth = janus({
			user: z.object({ email: z.email() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			clock,
			secondFactor: {
				issuer: 'Test',
				keys: [{ id: 'test', key: Buffer.alloc(32, 1).toString('base64') }],
			},
		});
		const credentials = { email: 'ada@example.com', password: 'correct horse' };
		const { user } = await signUpProved(auth, credentials);
		const { secret } = await auth.secondFactor.enroll(user);
		await auth.secondFactor.activate(user, totpCode(secret, clock.now()));
		clock.advance(30_000); // activation spent this step's code

		const result = await auth.signIn(credentials);
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const signedIn = await auth.secondFactor.confirm(
			result.challenge,
			totpCode(secret, clock.now()),
		);

		expect(signedIn.user.hasSecondFactor).toBe(true);
	});
});
