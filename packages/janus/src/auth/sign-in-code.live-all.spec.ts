import { describe, expect, it } from 'bun:test';
import { rejection } from '../../test/rejection';
import { email, liveApp } from './live-all.fixtures';
import { createMemoryStores } from './port/memory';
import { other } from './sign-in-code.fixtures';

describe("signInCode with live: 'all'", () => {
	it.each([0, 1])(
		'leaves both codes of two requests at once confirmable (%i first)',
		async (first) => {
			const { signUp, auth, code } = liveApp();
			await signUp();
			const issued = await Promise.all([code(), code()]);

			// A wrong guess, not TOKEN_SPENT: each challenge is still live.
			for (const one of issued) {
				expect(
					await rejection(
						auth.patient.signInCode.confirm(one.challenge, other(one.code)),
					),
				).toMatchObject({ code: 'CODE_INVALID' });
			}
			const picked = issued[first] as (typeof issued)[number];
			expect(
				(await auth.patient.signInCode.confirm(picked.challenge, picked.code))
					.status,
			).toBe('signedIn');
		},
	);

	it('does not cancel a code when another is asked for later', async () => {
		const { signUp, auth, code } = liveApp();
		await signUp();
		const first = await code();
		await code();

		expect(
			(await auth.patient.signInCode.confirm(first.challenge, first.code))
				.status,
		).toBe('signedIn');
	});

	it('spends the other codes once one is confirmed, and no link', async () => {
		const { signUp, auth, code, link } = liveApp();
		await signUp();
		const [first, second, third] = [await code(), await code(), await code()];
		const mailed = await link();

		await auth.patient.signInCode.confirm(second.challenge, second.code);

		for (const one of [first, third]) {
			expect(
				await rejection(
					auth.patient.signInCode.confirm(one.challenge, one.code),
				),
			).toMatchObject({ code: 'TOKEN_SPENT' });
		}
		expect((await auth.patient.magicLink.confirm(mailed.token)).status).toBe(
			'signedIn',
		);
	});

	it('counts the five attempts per challenge', async () => {
		const { signUp, auth, code } = liveApp();
		await signUp();
		const first = await code();
		const second = await code();

		for (let attempt = 0; attempt < 5; attempt += 1) {
			await rejection(
				auth.patient.signInCode.confirm(first.challenge, other(first.code)),
			);
		}
		expect(
			await rejection(
				auth.patient.signInCode.confirm(first.challenge, first.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			await rejection(
				auth.patient.signInCode.confirm(second.challenge, other(second.code)),
			),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect(
			(await auth.patient.signInCode.confirm(second.challenge, second.code))
				.status,
		).toBe('signedIn');
	});

	it('refuses every pending code of a deactivated user', async () => {
		const { signUp, auth, code } = liveApp();
		const { user } = await signUp();
		const issued = [await code(), await code()];
		await auth.patient.setActive(user, false);

		for (const one of issued) {
			expect(
				await rejection(
					auth.patient.signInCode.confirm(one.challenge, one.code),
				),
			).toMatchObject({ code: 'USER_INACTIVE' });
		}
	});

	it('refuses the codes sent to an address the user left, without spending the new ones', async () => {
		const { signUp, auth, code } = liveApp();
		const { user } = await signUp();
		const old = await code();
		await auth.patient.update(user, { email: 'lovelace@example.test' });
		const fresh = await code('lovelace@example.test');

		expect(
			await rejection(auth.patient.signInCode.confirm(old.challenge, old.code)),
		).toMatchObject({ code: 'TOKEN_STALE' });
		expect(
			(await auth.patient.signInCode.confirm(fresh.challenge, fresh.code))
				.status,
		).toBe('signedIn');
	});

	it('opens no session when the other codes cannot be spent', async () => {
		const store = createMemoryStores();
		let failing = false;
		const { signUp, auth, code } = liveApp({
			store: {
				...store,
				tokens: {
					...store.tokens,
					spendUserTokens: async (...args) => {
						if (failing) throw new Error('store down');
						return store.tokens.spendUserTokens(...args);
					},
				},
			},
		});
		const { user } = await signUp();
		await auth.patient.signInCode.confirm(
			...(await code().then((one) => [one.challenge, one.code] as const)),
		);
		await auth.signOutEverywhere(user);
		const issued = await code();
		failing = true;

		expect(
			await rejection(
				auth.patient.signInCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'STORE_FAILED' });
		expect(await auth.sessions.list(user)).toHaveLength(0);
	});

	it("keeps only the latest under 'latest', the default", async () => {
		const { signUp, auth, code } = liveApp({ codes: 'latest' });
		await signUp();
		const first = await code();
		await code();

		expect(
			await rejection(
				auth.patient.signInCode.confirm(first.challenge, first.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('is not switched on by the setting of the links, and still sends from two steps', async () => {
		const { signUp, auth, code } = liveApp({ codes: 'latest', links: 'all' });
		await signUp();
		const prepared = await auth.patient.signInCode.prepare(email);
		const sent = await prepared.send();
		await code();

		expect(
			await rejection(
				auth.patient.signInCode.confirm(
					sent?.challenge ?? '',
					sent?.code ?? '',
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});
});
