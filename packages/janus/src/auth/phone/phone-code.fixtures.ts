/**
 * An application whose users sign in with a code sent to their phone: a
 * `member` identified by a phone number alone, signed up on their first
 * code, and a `patient` with an e-mail and a password who may also be sent a
 * code by phone.
 */

import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

export const Member = z.strictObject({
	phone: z.string(),
	name: z.string().optional(),
});

export const Patient = z.strictObject({
	email: z.email(),
	phone: z.string().optional(),
});

export const adaPhone = '+237600000001';

export function phoneApp(options: { store?: JanusStores } = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 25));
	const store = options.store ?? createMemoryStores();
	const events: UserEvent[] = [];
	const auth = janus({
		users: {
			member: { schema: Member, phone: { field: 'phone', signUp: true } },
			patient: {
				schema: Patient,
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
	});
	return { auth, store, clock, events };
}
