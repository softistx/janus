/**
 * A phone-first user type's shared setup, for the `phone-first.*.spec.ts`
 * beside this file: a `member` whose account is its phone number, signed up
 * on its first code, with an optional e-mail as the fallback channel. No case
 * lives here.
 */

import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

export const PHONE = '+237600000001';
export const EMAIL = 'ada@example.test';
export const MINUTE = 60_000;

export function phoneFirst(store: JanusStores = createMemoryStores()) {
	const clock = fixedClock(Date.UTC(2026, 10, 30));
	const events: UserEvent[] = [];
	const auth = janus({
		users: {
			member: {
				schema: z.strictObject({
					phone: z.string(),
					email: z.email().optional(),
					name: z.string().optional(),
				}),
				phone: { field: 'phone', signUp: true },
				email: 'email',
			},
		},
		store,
		hasher,
		clock,
		events: (event) => void events.push(event),
	});
	return { auth, store, clock, events };
}

export type PhoneFirst = ReturnType<typeof phoneFirst>;

/** Signs the number up with a code: a user with a proved phone and a session. */
export async function signedUp(app: PhoneFirst, phone = PHONE) {
	const issued = await app.auth.member.phoneCode.request(phone);
	if (issued === null) throw new Error('expected a code');
	return app.auth.member.phoneCode.confirm(issued.challenge, issued.code);
}

/** A signed-up user holding `EMAIL`, proved by the changeEmail flow. */
export async function withProvedEmail(app: PhoneFirst) {
	const session = await signedUp(app);
	const sent = await app.auth.member.changeEmail.send(session.user, EMAIL);
	const user = await app.auth.member.changeEmail.confirm(sent.token);
	return { session, user };
}
