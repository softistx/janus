import { describe, expect, it } from 'bun:test';
import * as z from 'zod';
import { hasher, password } from '../../../test/auth';
import { fakeVerifier } from '../../../test/passkeys';
import { key } from '../../../test/second-factor';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { codeAt, fromBase32, stepAt } from '../totp';

const operator = z.strictObject({ username: z.string(), service: z.string() });

/** A type that signs in with a username has no e-mail to prove: nothing blocks a factor. */
describe('a second factor and a passkey, on a type with no e-mail', () => {
	it('enrolls, activates and gets passkey options while unverified', async () => {
		const clock = fixedClock(Date.UTC(2026, 8, 26));
		const auth = janus({
			user: operator,
			password: { login: 'username', normalize: 'none' },
			store: createMemoryStores(),
			hasher,
			clock,
			secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
			passkeys: {
				rpId: 'example.test',
				rpName: 'Clinic',
				origins: ['https://app.example.test'],
				verifier: fakeVerifier().verifier,
			},
		});
		const { user } = await auth.signUp({
			username: 'ada',
			service: 'lab',
			password,
		});

		const { secret } = await auth.secondFactor.enroll(user);
		const active = await auth.secondFactor.activate(
			user,
			codeAt(fromBase32(secret), stepAt(clock.now())),
		);
		const options = await auth.passkeys.registrationOptions(user);

		expect(active.user.hasSecondFactor).toBe(true);
		expect(options.challenge).not.toBe('');
	});
});
