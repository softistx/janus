/**
 * What a confirmed code or link spends of the other kind: what was sent to the
 * address before its user existed, which is under the address rather than the
 * user (`email-sign-up-tokens.ts`).
 */

import { describe, expect, it } from 'bun:test';
import { rejection } from '../../test/rejection';
import { StoreFailure } from '../errors/janus-error';
import { ada, asked, flows, kinds, signUpApp } from './email-sign-up.fixtures';
import { createMemoryStores } from './port/memory';
import { other } from './sign-in-code.fixtures';

const spent = { code: 'TOKEN_SPENT' };

const pairs = [
	['signInCode', 'magicLink'],
	['magicLink', 'signInCode'],
] as const;

for (const live of ['latest', 'all'] as const) {
	for (const [before, after] of pairs) {
		describe(`a ${after} confirmed with signUp, under '${live}'`, () => {
			it(`refuses the ${before} sent before the account it creates`, async () => {
				const { auth } = signUpApp({ live });
				const waiting = await asked(flows[before], auth);
				const confirmed = await asked(flows[after], auth);

				expect((await confirmed.confirm()).created).toBe(true);

				expect(await rejection(waiting.confirm())).toMatchObject(spent);
			});

			it(`refuses the ${before} sent before a holder's account`, async () => {
				const { auth } = signUpApp({ live });
				const waiting = await asked(flows[before], auth);
				await auth.member.create({ email: ada });
				const confirmed = await asked(flows[after], auth);

				expect((await confirmed.confirm()).created).toBe(false);

				expect(await rejection(waiting.confirm())).toMatchObject(spent);
			});

			it(`leaves the ${before} alone at a mere request`, async () => {
				const { auth } = signUpApp({ live });
				const waiting = await asked(flows[before], auth);
				await asked(flows[after], auth);

				expect((await waiting.confirm()).created).toBe(true);
			});

			it(`leaves the holder's own ${before}`, async () => {
				const { auth } = signUpApp({ live });
				await auth.member.create({ email: ada });
				const own = await asked(flows[before], auth);

				await (await asked(flows[after], auth)).confirm();

				expect((await own.confirm()).status).toBe('signedIn');
			});
		});
	}
}

/**
 * The reference stores, noting whose tokens are spent and each session, with
 * spending made to fail for the holders `down` names.
 */
function failingStores() {
	const stores = createMemoryStores();
	const state = {
		down: (_holder: string): boolean => false,
		spent: [] as string[],
		sessions: 0,
	};
	return {
		state,
		store: {
			...stores,
			tokens: {
				...stores.tokens,
				spendUserTokens: async (
					...args: Parameters<typeof stores.tokens.spendUserTokens>
				) => {
					state.spent.push(args[0]);
					if (state.down(args[0])) throw new Error('connect ECONNREFUSED');
					return stores.tokens.spendUserTokens(...args);
				},
			},
			sessions: {
				...stores.sessions,
				insertSession: async (
					...args: Parameters<typeof stores.sessions.insertSession>
				) => {
					state.sessions += 1;
					return stores.sessions.insertSession(...args);
				},
			},
		},
	};
}

describe('a confirmation with signUp, what else it does', () => {
	for (const [name, flow] of kinds) {
		for (const holder of [false, true]) {
			const whose = holder ? "a holder's" : "a new account's";
			it(`opens no session when ${whose} ${name} cannot spend the rest`, async () => {
				const { store, state } = failingStores();
				const { auth } = signUpApp({ store });
				const user = holder ? await auth.member.create({ email: ada }) : null;
				const issued = await asked(flow, auth);
				// Only what waits under the address: the user's own still works.
				state.down = (id) => id !== user?.id;

				const error = await rejection(issued.confirm());

				expect(error).toBeInstanceOf(StoreFailure);
				expect((error as StoreFailure).operation).toBe('spendUserTokens');
				expect(state.sessions).toBe(0);
			});
		}

		it(`spends nothing more for a ${name} of a type that does not sign up`, async () => {
			const { store, state } = failingStores();
			const { auth } = signUpApp({ store, signUp: false });
			const user = await auth.member.create({ email: ada });
			const issued = await asked(flow, auth);
			state.spent.length = 0;

			await issued.confirm();

			// The first proof of the address spends the user's tokens, no other.
			expect(new Set(state.spent)).toEqual(new Set([user.id]));
		});
	}

	it('tries every spend of a revocation before it rejects', async () => {
		for (const address of [ada, 'nobody@example.test']) {
			const { store, state } = failingStores();
			const { auth } = signUpApp({ store });
			await auth.member.create({ email: ada });
			state.down = () => true;
			state.spent.length = 0;

			const error = await rejection(auth.member.revokeEmailSignIns(address));

			expect(error).toBeInstanceOf(StoreFailure);
			// Held or not, the store is written the same number of times.
			expect(state.spent).toHaveLength(4);
		}
	});

	it('spends nothing when the code is wrong', async () => {
		const { auth } = signUpApp();
		const waiting = await asked(flows.magicLink, auth);
		const issued = await auth.member.signInCode.request(ada);
		if (issued === null) throw new Error('expected a code');

		await rejection(
			auth.member.signInCode.confirm(issued.challenge, other(issued.code)),
		);

		expect((await waiting.confirm()).created).toBe(true);
	});

	it('makes one user of a code and a link confirmed at once', async () => {
		const { auth } = signUpApp();
		const code = await asked(flows.signInCode, auth);
		const link = await asked(flows.magicLink, auth);

		const results = await Promise.allSettled([code.confirm(), link.confirm()]);

		const answers = results.flatMap((result) =>
			result.status === 'fulfilled' ? [result.value] : [],
		);
		expect(answers.filter((answer) => answer.created)).toHaveLength(1);
		const ids = answers.map((answer) =>
			answer.status === 'signedIn' ? answer.user.id : null,
		);
		expect(new Set(ids).size).toBe(1);
		for (const result of results) {
			if (result.status === 'rejected') {
				expect(result.reason).toMatchObject(spent);
			}
		}
	});
});
