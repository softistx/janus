import { describe, expect, it } from 'bun:test';
import * as z from 'zod';
import { key } from '../../../test/second-factor';
import { adaGoogle, callbackOf, fakeProvider } from '../../../test/social';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { codeAt, fromBase32, stepAt } from '../totp';

describe('social.complete: a passwordless type with a second factor', () => {
	it('asks for the second factor of a user who has one, and not before', async () => {
		const google = fakeProvider('google');
		const clock = fixedClock(Date.UTC(2026, 10, 4));
		const auth = janus({
			user: z.strictObject({ email: z.email(), name: z.string() }),
			store: createMemoryStores(),
			clock,
			secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
			social: {
				providers: { google: google.provider },
				signUp: (profile) => ({
					email: profile.email ?? '',
					name: profile.name ?? 'Unnamed',
				}),
			},
		});
		const through = async (code: string) => {
			const start = await auth.social.start({ provider: 'google' });
			google.answer(code, adaGoogle);
			return auth.social.complete({
				callback: callbackOf(start, code),
				flow: start.flow,
			});
		};

		const first = await through('c1');
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const { secret } = await auth.secondFactor.enroll(first.user);
		await auth.secondFactor.activate(
			first.user,
			codeAt(fromBase32(secret), stepAt(clock.now())),
		);

		const second = await through('c2');
		// `social.complete` is typed apart from the type's second factor.
		const status: string = second.status;
		expect(status).toBe('secondFactor');
		expect('token' in second).toBe(false);
	});
});
