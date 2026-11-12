import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher, password, signUpProved } from '../../../test/auth';
import { fakeVerifier, setup, withPasskey } from '../../../test/passkeys';
import { key } from '../../../test/second-factor';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

describe('activating a second factor, and the passkeys it sweeps', () => {
	it('keeps the passkeys of an already active factor: the second activation is refused', async () => {
		const context = setup();
		const { user, secret, credentialId } = await withPasskey(context);

		await expect(
			context.auth.secondFactor.activate(user, context.codeOf(secret)),
		).rejects.toMatchObject({ code: 'SECOND_FACTOR_ACTIVE' });

		const listed = await context.auth.passkeys.list(user);
		expect(listed.map((one) => one.credentialId)).toEqual([credentialId]);
	});

	it('leaves another type’s passkeys alone when activated through the wrong type', async () => {
		const store = createMemoryStores();
		const clock = fixedClock(Date.UTC(2026, 8, 26));
		const auth = janus({
			users: {
				patient: {
					schema: z.strictObject({ email: z.email() }),
					password: { login: 'email' },
				},
				staff: {
					schema: z.strictObject({ username: z.string() }),
					password: { login: 'username', normalize: 'none' },
				},
			},
			store,
			hasher,
			clock,
			secondFactor: {
				issuer: 'Clinic',
				keys: [{ id: 'k1', key: key(1) }],
			},
			passkeys: {
				rpId: 'example.test',
				rpName: 'Clinic',
				origins: ['https://app.example.test'],
				verifier: fakeVerifier().verifier,
			},
		});
		const { user } = await signUpProved(auth.patient, {
			email: 'ada@example.test',
			password,
		});
		const { secret } = await auth.patient.secondFactor.enroll(user);
		await store.passkeys?.insertPasskey({
			credentialId: 'cred-1',
			userId: user.id,
			publicKey: 'key',
			counter: 0,
			transports: [],
			aaguid: '00000000-0000-0000-0000-000000000000',
			backupEligible: true,
			backedUp: false,
			name: 'Laptop',
			createdAt: clock.now(),
			lastUsedAt: null,
		});

		await expect(
			auth.staff.secondFactor.activate(user, secret),
		).rejects.toBeDefined();

		expect(await store.passkeys?.listUserPasskeys(user.id)).toHaveLength(1);
	});
});
