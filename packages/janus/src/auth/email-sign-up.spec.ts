import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { bearer, hasher } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { fixedClock } from '../time/clock';
import {
	ada,
	asked,
	kinds,
	session,
	signUpApp,
	tokenIds,
} from './email-sign-up.fixtures';
import { janus } from './janus';
import { createMemoryStores } from './port/memory';

for (const [name, flow] of kinds) {
	describe(`${name} with signUp`, () => {
		it('writes no user at the request, and answers none', async () => {
			const { auth, store, events } = signUpApp();

			const issued = await asked(flow, auth);

			expect(issued.user).toBeNull();
			expect(issued.email).toBe(ada);
			expect(events).toEqual([]);
			expect(await store.users.findUserByLogin('member', ada)).toBeNull();
		});

		it('creates the user on the first confirm, the e-mail proved', async () => {
			const { auth, events } = signUpApp();

			const signedIn = session(await (await asked(flow, auth)).confirm());

			expect(signedIn.created).toBe(true);
			expect(signedIn.user).toMatchObject({
				type: 'member',
				email: ada,
				emailVerified: true,
				hasPassword: false,
			});
			expect(events.map((event) => event.type)).toEqual(['user.created']);
			expect((await auth.authenticate(bearer(signedIn.token)))?.user.id).toBe(
				signedIn.user.id,
			);
		});

		it('signs the same user in on the next one, creating nobody', async () => {
			const { auth } = signUpApp();
			const first = session(await (await asked(flow, auth)).confirm());

			const second = await asked(flow, auth, 'Ada@Example.test');
			expect(second.user?.id).toBe(first.user.id);
			const again = session(await second.confirm());

			expect(again.created).toBe(false);
			expect(again.user.id).toBe(first.user.id);
		});

		it('sends to the address trimmed and lowercased', async () => {
			const { auth } = signUpApp();

			const issued = await asked(flow, auth, '  Ada@Example.test ');

			expect(issued.email).toBe(ada);
		});

		it('sends nothing for what is no e-mail address', async () => {
			const { auth } = signUpApp();

			for (const address of [
				'',
				'ada',
				'+237600000001',
				'ada @example.test',
				`${'a'.repeat(250)}@example.test`,
			]) {
				expect(await flow(auth, address)).toBeNull();
			}
		});

		it('holds the token under a keyed hash of the type and the address', async () => {
			const spy = tokenIds();
			const { auth } = signUpApp({ store: spy.store });

			await asked(flow, auth);
			await asked(flow, auth, 'ADA@example.test');

			const held = spy.ids.filter((id) => id.startsWith(`${name}:`));
			expect(held).toHaveLength(2);
			expect(new Set(held).size).toBe(1);
			expect(held[0]?.toLowerCase()).not.toContain('example');
		});

		it('creates one user from two confirmations in parallel', async () => {
			const store = createMemoryStores();
			let inserts = 0;
			const { auth, events } = signUpApp({
				live: 'all',
				store: {
					...store,
					users: {
						...store.users,
						insertUser: async (record) => {
							inserts += 1;
							return store.users.insertUser(record);
						},
					},
				},
			});
			const first = await asked(flow, auth);
			const second = await asked(flow, auth);

			const answers = await Promise.all([first.confirm(), second.confirm()]);

			expect(inserts).toBe(2);
			expect(answers.map((answer) => answer.created).sort()).toEqual([
				false,
				true,
			]);
			const [one, other] = answers.map((answer) => session(answer).user.id);
			expect(one).toBe(other);
			expect(
				events.filter((event) => event.type === 'user.created'),
			).toHaveLength(1);
		});

		it('redeems one confirmation once, even in parallel', async () => {
			const { auth } = signUpApp();
			const issued = await asked(flow, auth);

			const answers = await Promise.allSettled([
				issued.confirm(),
				issued.confirm(),
			]);

			expect(answers.map((answer) => answer.status).sort()).toEqual([
				'fulfilled',
				'rejected',
			]);
			expect(
				answers.find((answer) => answer.status === 'rejected')?.reason,
			).toMatchObject({ code: 'TOKEN_SPENT' });
		});

		it('refuses a lapsed one, creating nobody', async () => {
			const { auth, store, clock } = signUpApp();
			const issued = await asked(flow, auth);

			clock.advance(15 * 60_000);

			expect(await rejection(issued.confirm())).toMatchObject({
				code: 'TOKEN_EXPIRED',
			});
			expect(await store.users.findUserByLogin('member', ada)).toBeNull();
		});

		it('keeps the default for a type without signUp: nothing for nobody', async () => {
			const { auth } = signUpApp();

			expect(await auth.patient[name as 'signInCode'].request(ada)).toBeNull();
		});

		it('is off with signUp: false', async () => {
			const { auth } = signUpApp({ signUp: false });

			expect(await flow(auth, ada)).toBeNull();
		});

		it('asks the application before creating, and creates nobody on a refusal', async () => {
			const seen: unknown[] = [];
			const { auth, store, events } = signUpApp({
				signUp: (identity) => {
					seen.push(identity);
					return false;
				},
			});
			const issued = await asked(flow, auth);
			expect(seen).toEqual([]);

			expect(await rejection(issued.confirm())).toMatchObject({
				code: 'TOKEN_UNKNOWN',
				userId: undefined,
			});

			expect(seen).toEqual([{ email: ada, userType: 'member' }]);
			expect(events).toEqual([]);
			expect(await store.users.findUserByLogin('member', ada)).toBeNull();
			expect(await rejection(issued.confirm())).toMatchObject({
				code: 'TOKEN_SPENT',
			});
		});

		it('refuses on anything but true', async () => {
			const { auth } = signUpApp({
				signUp: (async () => 'yes') as unknown as () => boolean,
			});

			expect(
				await rejection((await asked(flow, auth)).confirm()),
			).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		});

		it("rethrows the application's own refusal, creating nobody", async () => {
			const reserved = new Error('reserved');
			const { auth, store } = signUpApp({
				signUp: async () => {
					throw reserved;
				},
			});

			expect(await rejection((await asked(flow, auth)).confirm())).toBe(
				reserved,
			);
			expect(await store.users.findUserByLogin('member', ada)).toBeNull();
		});

		it('does not ask the application about an address somebody holds', async () => {
			let calls = 0;
			const { auth } = signUpApp({
				signUp: () => {
					calls += 1;
					return false;
				},
			});
			const member = await auth.member.create({ email: ada });

			const signedIn = await (await asked(flow, auth)).confirm();

			expect(signedIn).toMatchObject({
				created: false,
				user: { id: member.id },
			});
			expect(calls).toBe(0);
		});
	});
}

/** A single-type application over `schema`, with both sign-ups on. */
const single = (schema: z.ZodType<{ email: string }, { email: string }>) =>
	janus({
		user: schema,
		signInCode: { signUp: true },
		magicLink: { signUp: true },
		store: createMemoryStores(),
		hasher,
		clock: fixedClock(Date.UTC(2026, 11, 23)),
	});

describe('sign-up by e-mail, the single-type form', () => {
	it('signs up a user with no password', async () => {
		const auth = single(z.strictObject({ email: z.email() }));
		const issued = await auth.signInCode.request(ada);
		if (issued === null) throw new Error('expected a code');

		const signedIn = await auth.signInCode.confirm(
			issued.challenge,
			issued.code,
		);

		expect(signedIn).toMatchObject({
			created: true,
			user: { type: 'user', email: ada, emailVerified: true },
		});
	});

	it('refuses with USER_INVALID a schema that no longer takes the e-mail alone', async () => {
		// The request checked the address; the schema changed before the confirm.
		let needsName = false;
		const auth = single(
			z.strictObject({ email: z.email() }).refine(() => !needsName),
		);
		const issued = await auth.signInCode.request(ada);
		if (issued === null) throw new Error('expected a code');
		needsName = true;

		expect(
			await rejection(auth.signInCode.confirm(issued.challenge, issued.code)),
		).toMatchObject({ code: 'USER_INVALID' });
	});

	it('refuses with USER_INVALID a schema that makes it another address', async () => {
		let rewrites = false;
		const auth = single(
			z.strictObject({
				email: z
					.email()
					.transform((value) => (rewrites ? `not-${value}` : value)),
			}),
		);
		const issued = await auth.magicLink.request(ada);
		if (issued === null) throw new Error('expected a link');
		rewrites = true;

		expect(await rejection(auth.magicLink.confirm(issued.token))).toMatchObject(
			{ code: 'USER_INVALID' },
		);
		expect(await auth.findByEmail(`not-${ada}`)).toBeNull();
	});

	it('sends nothing for a schema that makes it another address', async () => {
		const auth = single(
			z.strictObject({
				email: z.email().transform((value) => `not-${value}`),
			}),
		);

		expect(await auth.signInCode.request(ada)).toBeNull();
		expect(await auth.magicLink.request(ada)).toBeNull();
	});
});

describe('sign-up by e-mail, across types', () => {
	it("answers another type's code and link as unknown", async () => {
		const signs = {
			schema: z.strictObject({ email: z.email() }),
			signInCode: { signUp: true },
			magicLink: { signUp: true },
		} as const;
		const auth = janus({
			users: { member: signs, guest: signs },
			store: createMemoryStores(),
		});
		const code = await auth.member.signInCode.request(ada);
		const link = await auth.member.magicLink.request(ada);
		if (code === null || link === null) throw new Error('expected both');

		expect(
			await rejection(auth.guest.signInCode.confirm(code.challenge, code.code)),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(
			await rejection(auth.guest.magicLink.confirm(link.token)),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(await auth.guest.findByEmail(ada)).toBeNull();
		expect(await auth.member.findByEmail(ada)).toBeNull();
	});
});
