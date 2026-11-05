import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, fakeProvider } from '../../../test/social';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const Patient = z.object({ email: z.email(), name: z.string() });

function clinic() {
	const google = fakeProvider('google');
	const auth = janus({
		users: {
			patient: {
				schema: Patient,
				social: {
					providers: { google: google.provider },
					signUp: (p) => ({ email: p.email ?? '', name: p.name ?? '' }),
				},
			},
			staff: {
				schema: Patient,
				social: { providers: { google: google.provider } },
			},
		},
		store: createMemoryStores(),
	});
	return { auth, google };
}

describe('social.complete across user types', () => {
	it('signs a stranger up as the type the flow named', async () => {
		const { auth, google } = clinic();
		const start = await auth.social.start({
			type: 'patient',
			provider: 'google',
		});
		google.answer('c1', adaGoogle);

		const result = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		if (result.status !== 'signedIn') throw new Error('session');
		expect(result.user.type).toBe('patient');
	});

	it('refuses an account linked to a user of another type (SOCIAL_ACCOUNT_TAKEN)', async () => {
		const { auth, google } = clinic();
		const patient = await auth.social.start({
			type: 'patient',
			provider: 'google',
		});
		google.answer('c1', adaGoogle);
		await auth.social.complete({
			callback: callbackOf(patient, 'c1'),
			flow: patient.flow,
		});

		const staff = await auth.social.start({
			type: 'staff',
			provider: 'google',
		});
		google.answer('c2', adaGoogle);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(staff, 'c2'),
					flow: staff.flow,
				}),
			),
		).toMatchObject({ code: 'SOCIAL_ACCOUNT_TAKEN' });
	});

	it('does not sign strangers up on a type without signUp', async () => {
		const { auth, google } = clinic();
		const start = await auth.social.start({
			type: 'staff',
			provider: 'google',
		});
		google.answer('c1', adaGoogle);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'SIGN_UP_DISABLED' });
	});
});
