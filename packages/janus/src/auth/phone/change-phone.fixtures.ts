/**
 * `changePhone`'s shared setup, for the `change-phone.*.spec.ts` beside this
 * file: a `patient` with an e-mail (the password login) and an optional
 * phone, a second factor and passkeys configured, an events recorder, and
 * Ada signed in. No case lives here.
 */

import { z } from 'zod';
import { bearer, hasher, password } from '../../../test/auth';
import { fakeVerifier } from '../../../test/passkeys';
import { totpCode } from '../../testing';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

export const OLD_PHONE = '+237600000001';
export const NEW_PHONE = '+237600000002';
export const email = 'ada@example.test';
export const MINUTE = 60_000;

export function changing(store: JanusStores = createMemoryStores()) {
	const clock = fixedClock(Date.UTC(2026, 10, 26));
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
			// A type with an e-mail and no phone.
			guest: { schema: z.strictObject({ email: z.email() }) },
		},
		store,
		hasher,
		clock,
		events: (event) => void events.push(event),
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
	const types = () => events.map((event) => event.type);
	return { auth, store, clock, events, types };
}

export type Changing = ReturnType<typeof changing>;

/**
 * Ada, with a password and her e-mail proved, the number `phone` set and —
 * with `proved` — proved too, signed in: the user, and a request that
 * presents her session.
 */
export async function signedIn(
	app: Changing,
	options: { readonly phone?: string; readonly proved?: boolean } = {},
) {
	const { auth, store } = app;
	const created = await auth.patient.create({
		email,
		...(options.phone === undefined ? {} : { phone: options.phone }),
		password,
	});
	// The e-mail is stamped through the store: its first proof by the flow
	// would remove a number that is set and unproved.
	const record = await store.users.findUser(created.id);
	if (record === null) throw new Error('signedIn: no user');
	await store.users.updateUser(
		record.id,
		{
			emailVerifiedAt: app.clock.now(),
			...(options.proved === true ? { phoneVerifiedAt: app.clock.now() } : {}),
			updatedAt: app.clock.now(),
		},
		record.version,
	);
	const signed = await auth.patient.signIn({ email, password });
	if (signed.status !== 'signedIn') throw new Error('expected a session');
	return {
		user: await auth.patient.get(created.id),
		session: signed.session,
		request: bearer(signed.token),
	};
}

/** A code that is not `code`: the one a user mistypes. */
export const other = (code: string) =>
	code === '000000' ? '111111' : '000000';

/** Enrolls and activates a TOTP for `user`. */
export async function withFactor(
	{ auth, clock }: Changing,
	user: { readonly id: string },
) {
	const { secret } = await auth.patient.secondFactor.enroll(user);
	await auth.patient.secondFactor.activate(user, totpCode(secret, clock.now()));
	clock.advance(30_000);
}
