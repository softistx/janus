/**
 * `janus()`, wired the way an application wires it — Zod schemas, scrypt, the
 * reference store, a clock the spec drives — for the specs under `src/auth/`.
 *
 * Two applications: `setup()` has one user type, `clinic()` has patients
 * and staff, where staff sign in with a username and have no e-mail.
 *
 * scrypt at cost 10 rather than 17: the specs exercise every line of the
 * hasher, and do not need 128 MiB per hash to do it.
 */

import { z } from 'zod';
import type { UserEventListener } from '../src/auth/events';
import { scryptHasher } from '../src/auth/hashers';
import { janus } from '../src/auth/janus';
import { createMemoryStores } from '../src/auth/port/memory';
import type { JanusStores } from '../src/auth/port/types';
import type { RelationStore } from '../src/permissions/port/types';
import { fixedClock } from '../src/time/clock';

export const hasher = scryptHasher({ cost: 10 });

export const person = z.strictObject({
	email: z.email(),
	name: z.string().max(256),
	nickname: z.string().optional(),
});

export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };
export const password = 'correct horse';

export function setup(options: { store?: JanusStores } = {}) {
	const clock = fixedClock(Date.UTC(2026, 8, 23));
	const store = options.store ?? createMemoryStores();
	const auth = janus({
		user: person,
		password: { login: 'email' },
		session: { lifespan: '7d', renewAfter: '1d' },
		store,
		hasher,
		clock,
	});

	return { auth, store, clock };
}

export const Patient = z.strictObject({
	email: z.email(),
	birthDate: z.string(),
});

export const Staff = z.strictObject({
	username: z.string(),
	service: z.string(),
});

export function clinic(
	options: {
		store?: JanusStores;
		relations?: RelationStore;
		events?: UserEventListener;
	} = {},
) {
	const clock = fixedClock(Date.UTC(2026, 8, 23));
	const store = options.store ?? createMemoryStores();
	const auth = janus({
		users: {
			patient: { schema: Patient, password: { login: 'email' } },
			staff: {
				schema: Staff,
				password: { login: 'username', normalize: 'none' },
				session: { lifespan: '8h', renewAfter: false },
			},
		},
		store,
		hasher,
		clock,
		...(options.relations === undefined
			? {}
			: { relations: options.relations }),
		...(options.events === undefined ? {} : { events: options.events }),
	});

	return { auth, store, clock };
}

/**
 * An e-mail written straight in the store, past janus: nothing is spent, so a
 * code or link sent to the former one is left for its `confirm` to refuse.
 */
export async function writeEmail(
	store: JanusStores,
	id: string,
	email: string,
): Promise<void> {
	const record = await store.users.findUser(id as never);
	if (record === null) throw new Error(`writeEmail: no user ${id}`);
	const former = record.fields['email'];
	await store.users.updateUser(
		record.id,
		{
			fields: { ...record.fields, email },
			logins: record.logins.map((login) => (login === former ? email : login)),
			updatedAt: record.updatedAt,
		},
		record.version,
	);
}

/** A request carrying a session token, as a bearer. */
export const bearer = (token: string) =>
	new Headers({ authorization: `Bearer ${token}` });

/**
 * `signUp`, then the e-mail proved: a second factor or a passkey is only
 * accepted on an account whose e-mail is proved. The user answered is the one
 * `signUp` made, as it stood before the proof.
 */
export async function signUpProved<
	Auth extends {
		signUp(input: never): Promise<{ user: unknown }>;
		verifyEmail: {
			send(user: never): Promise<{ token: string }>;
			confirm(token: string): Promise<unknown>;
		};
	},
>(
	auth: Auth,
	...args: Parameters<Auth['signUp']>
): Promise<Awaited<ReturnType<Auth['signUp']>>> {
	const created = (await (auth.signUp as (...a: unknown[]) => Promise<unknown>)(
		...args,
	)) as Awaited<ReturnType<Auth['signUp']>>;
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send((created as { user: never }).user)).token,
	);
	return created;
}

/**
 * Puts an account back to "e-mail never proved", the state a second factor
 * stored before enrollment needed a proved e-mail is still in: what a first
 * proof is specified against. A factor cannot be enrolled in that state any
 * more, so a spec of the first proof enrolls first and calls this after.
 */
export async function unprove(store: JanusStores, id: string): Promise<void> {
	const record = await store.users.findUser(id as never);
	if (record === null) throw new Error(`unprove: no user ${id}`);
	await store.users.updateUser(
		record.id,
		{ emailVerifiedAt: null, updatedAt: record.updatedAt },
		record.version,
	);
}
