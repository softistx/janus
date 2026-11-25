import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher, password } from '../../../test/auth';
import { totpCode } from '../../testing';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { adaPhone } from './phone-code.fixtures';

function twoFactorPhones() {
	const clock = fixedClock(Date.UTC(2026, 10, 25));
	const auth = janus({
		users: {
			patient: {
				schema: z.strictObject({
					email: z.email(),
					phone: z.string().optional(),
				}),
				password: { login: 'email' },
				phone: 'phone',
			},
		},
		store: createMemoryStores(),
		hasher,
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 7).toString('base64') }],
		},
	});
	return { auth, clock };
}

async function signInByPhone(auth: ReturnType<typeof twoFactorPhones>['auth']) {
	const issued = await auth.patient.phoneCode.request(adaPhone);
	if (issued === null) throw new Error('expected a code');
	return auth.patient.phoneCode.confirm(issued.challenge, issued.code);
}

describe('phoneCode.confirm and a second factor', () => {
	it('asks for an active factor on a proved phone, as signIn does', async () => {
		const { auth, clock } = twoFactorPhones();
		const user = await auth.patient.create({
			email: 'ada@example.test',
			phone: adaPhone,
		});
		// The phone proved first, then the e-mail, then the factor enrolled.
		expect((await signInByPhone(auth)).status).toBe('signedIn');
		await auth.patient.setEmailVerified(user, true);
		await auth.patient.setPassword(user, password);
		const { secret } = await auth.patient.secondFactor.enroll(user);
		await auth.patient.secondFactor.activate(
			user,
			totpCode(secret, clock.now()),
		);

		const result = await signInByPhone(auth);

		expect(result.status).toBe('secondFactor');
	});
});
