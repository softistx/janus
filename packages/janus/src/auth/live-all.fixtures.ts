/**
 * What the `live: 'all'` specs share: an application with an e-mail password
 * login and a phone, where `signInCode` and `magicLink` keep what they sent.
 * Specs only — no case lives here.
 */

import { z } from 'zod';
import { hasher, password } from '../../test/auth';
import { fixedClock } from '../time/clock';
import type { LiveTokens } from './config';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';
import type { JanusStores } from './port/types';

export const email = 'ada@example.test';
export const phone = '+237600000001';

export function liveApp(
	options: {
		readonly codes?: LiveTokens;
		readonly links?: LiveTokens;
		readonly store?: JanusStores;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 11, 23));
	const store = options.store ?? createMemoryStores();
	const auth = janus({
		users: {
			patient: {
				schema: z.strictObject({
					email: z.email(),
					phone: z.string().optional(),
				}),
				password: { login: 'email' },
				phone: { field: 'phone' },
			},
			member: {
				schema: z.strictObject({ phone: z.string() }),
				phone: { field: 'phone', signUp: true },
			},
		},
		store,
		hasher,
		clock,
		signInCode: { live: options.codes ?? 'all' },
		magicLink: { live: options.links ?? 'all' },
	});
	const signUp = () => auth.patient.signUp({ email, phone, password });

	/** A sign-in code asked for `address`, which the specs know is held. */
	async function code(address = email) {
		const issued = await auth.patient.signInCode.request(address);
		if (issued === null) throw new Error('expected a code');
		return issued;
	}

	/** A sign-in link asked for `address`, which the specs know is held. */
	async function link(address = email) {
		const issued = await auth.patient.magicLink.request(address);
		if (issued === null) throw new Error('expected a link');
		return issued;
	}

	/** A code sent to `number`. */
	async function sms(number = phone) {
		const issued = await auth.patient.phoneCode.request(number);
		if (issued === null) throw new Error('expected a phone code');
		return issued;
	}

	return { auth, store, clock, signUp, code, link, sms };
}
