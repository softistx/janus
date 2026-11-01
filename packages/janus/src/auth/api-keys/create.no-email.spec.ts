import { describe, expect, it } from 'bun:test';
import { hasher, Patient, password, Staff } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryApiKeys, createMemoryStores } from '../port/memory';

function clinicWithKeys() {
	return janus({
		users: {
			patient: { schema: Patient, password: { login: 'email' } },
			staff: {
				schema: Staff,
				password: { login: 'username', normalize: 'none' },
			},
		},
		store: createMemoryStores(),
		hasher,
		clock: fixedClock(Date.UTC(2026, 8, 23)),
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
		},
	});
}

describe('apiKeys.create, on a type with no e-mail', () => {
	it('holds a key for a user who signs in with a username: nothing to squat, nothing to verify', async () => {
		const auth = clinicWithKeys();
		const staff = await auth.staff.signUp({
			username: 'ada',
			service: 'lab',
			password,
		});
		const current = await auth.authenticate({
			authorization: `Bearer ${staff.token}`,
		});
		if (current === null) throw new Error('expected a session');

		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});

		expect(apiKey.userId).toBe(staff.user.id);
	});

	it('still refuses a patient whose e-mail is not verified', async () => {
		const auth = clinicWithKeys();
		const patient = await auth.patient.signUp({
			email: 'ada@example.test',
			birthDate: '1815-12-10',
			password,
		});
		const current = await auth.authenticate({
			authorization: `Bearer ${patient.token}`,
		});
		if (current === null) throw new Error('expected a session');

		expect(
			await rejection(
				auth.apiKeys.create(current, { name: 'CI', lifetime: '30d' }),
			),
		).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});
});
