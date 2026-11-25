/**
 * A user type with both channels, an e-mail (the password login) and an
 * optional phone, and a second factor and passkeys configured: what the
 * rules between the two channels' first proofs are written against.
 */

import { z } from 'zod';
import { hasher, password } from '../../../test/auth';
import { fakeVerifier } from '../../../test/passkeys';
import { totpCode } from '../../testing';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

export const victimEmail = 'ada@example.test';
export const squatterEmail = 'mallory@example.test';
export const squatterPhone = '+237600000666';
/** The victim's number: `adaPhone` of `phone-code.fixtures.ts`, which a fixtures file may not import. */
const adaPhone = '+237600000001';

export function channels() {
	const clock = fixedClock(Date.UTC(2026, 10, 25));
	const store = createMemoryStores();
	const events: UserEvent[] = [];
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
		store,
		hasher,
		clock,
		events: (event) => {
			events.push(event);
		},
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 7).toString('base64') }],
		},
		passkeys: {
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			verifier: fakeVerifier().verifier,
		},
	});

	/** A code sent to `phone`, confirmed. */
	async function byPhone(phone = adaPhone) {
		const issued = await auth.patient.phoneCode.request(phone);
		if (issued === null) throw new Error('expected a phone code');
		return auth.patient.phoneCode.confirm(issued.challenge, issued.code);
	}

	/** A code sent to `email`, confirmed. */
	async function byEmail(email: string) {
		const issued = await auth.patient.signInCode.request(email);
		if (issued === null) throw new Error('expected an e-mailed code');
		return auth.patient.signInCode.confirm(issued.challenge, issued.code);
	}

	/** Enrolls and activates a TOTP for `user`. */
	async function withFactor(user: { readonly id: string }) {
		const { secret } = await auth.patient.secondFactor.enroll(user);
		await auth.patient.secondFactor.activate(
			user,
			totpCode(secret, clock.now()),
		);
		clock.advance(30_000);
	}

	return { auth, store, clock, events, byPhone, byEmail, withFactor, password };
}
