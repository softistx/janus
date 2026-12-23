/**
 * What the sign-up-by-e-mail specs share: a `member` who signs up with their
 * first e-mailed code or link, and a `patient` who does not. Specs only — no
 * case lives here.
 */

import { z } from 'zod';
import { hasher } from '../../test/auth';
import { fixedClock } from '../time/clock';
import type { EmailSignUp, LiveTokens } from './config';
import type { UserEvent } from './events';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';
import type { JanusStores } from './port/types';

export const Member = z.strictObject({
	email: z.email(),
	name: z.string().optional(),
});

export const ada = 'ada@example.test';

export function signUpApp(
	options: {
		readonly store?: JanusStores;
		readonly signUp?: EmailSignUp;
		readonly live?: LiveTokens;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 11, 23));
	const store = options.store ?? createMemoryStores();
	const events: UserEvent[] = [];
	const signUp = options.signUp ?? true;
	const live = options.live ?? 'latest';
	const auth = janus({
		users: {
			member: {
				schema: Member,
				password: { login: 'email' },
				signInCode: { signUp },
				magicLink: { signUp },
			},
			patient: { schema: Member, password: { login: 'email' } },
		},
		signInCode: { live },
		magicLink: { live },
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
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

type Auth = ReturnType<typeof signUpApp>['auth'];

/** The two sign-ups by e-mail, each from its request to its confirmation. */
export const flows = {
	async signInCode(auth: Auth, address: string) {
		const issued = await auth.member.signInCode.request(address);
		if (issued === null) return null;
		return {
			user: issued.user,
			email: issued.email,
			confirm: () =>
				auth.member.signInCode.confirm(issued.challenge, issued.code),
		};
	},
	async magicLink(auth: Auth, address: string) {
		const issued = await auth.member.magicLink.request(address);
		if (issued === null) return null;
		return {
			user: issued.user,
			email: issued.email,
			confirm: () => auth.member.magicLink.confirm(issued.token),
		};
	},
};

export const kinds = Object.entries(flows);

/** A code or a link asked for `address`, which the spec expects to be sent. */
export async function asked(
	flow: (typeof flows)[keyof typeof flows],
	auth: Auth,
	address = ada,
) {
	const issued = await flow(auth, address);
	if (issued === null) throw new Error('expected one to be sent');
	return issued;
}

/** The session an answer opened, for a spec that expects no second factor. */
export function session<A extends { readonly status: string }>(answer: A) {
	if (answer.status !== 'signedIn') throw new Error('expected a session');
	return answer as Extract<A, { readonly status: 'signedIn' }>;
}

/** The store, noting the user id each one-time token is held under. */
export function tokenIds(store: JanusStores = createMemoryStores()) {
	const ids: string[] = [];
	return {
		ids,
		store: {
			...store,
			tokens: {
				...store.tokens,
				insertToken: async (
					record: Parameters<typeof store.tokens.insertToken>[0],
				) => {
					ids.push(`${record.kind}:${record.userId}`);
					return store.tokens.insertToken(record);
				},
			},
		},
	};
}
