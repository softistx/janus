import { describe, expect, it } from 'bun:test';
import { rejection } from '../../test/rejection';
import { ada, asked, kinds, signUpApp } from './email-sign-up.fixtures';
import { other } from './sign-in-code.fixtures';

for (const [name, flow] of kinds) {
	describe(`${name} with signUp, which ones stay live`, () => {
		it("keeps only the last one asked for, under 'latest'", async () => {
			const { auth } = signUpApp();
			const first = await asked(flow, auth);
			const second = await asked(flow, auth);

			expect(await rejection(first.confirm())).toMatchObject({
				code: 'TOKEN_SPENT',
			});
			expect((await second.confirm()).created).toBe(true);
		});

		it("ends the one from before the account, under 'latest', when its holder asks for one", async () => {
			const { auth } = signUpApp();
			const before = await asked(flow, auth);
			await auth.member.create({ email: ada });
			await asked(flow, auth);

			expect(await rejection(before.confirm())).toMatchObject({
				code: 'TOKEN_SPENT',
			});
		});

		it("spends the others of the address once one signs up, under 'all'", async () => {
			const { auth } = signUpApp({ live: 'all' });
			const first = await asked(flow, auth);
			const second = await asked(flow, auth);

			await first.confirm();

			expect(await rejection(second.confirm())).toMatchObject({
				code: 'TOKEN_SPENT',
			});
		});

		it("spends the ones from before the account once its holder signs in, under 'all'", async () => {
			const { auth } = signUpApp({ live: 'all' });
			const before = await asked(flow, auth);
			await auth.member.create({ email: ada });
			const after = await asked(flow, auth);

			await after.confirm();

			expect(await rejection(before.confirm())).toMatchObject({
				code: 'TOKEN_SPENT',
			});
		});

		it("spends the holder's own once one from before the account signs in, under 'all'", async () => {
			const { auth } = signUpApp({ live: 'all' });
			const first = await asked(flow, auth);
			const second = await asked(flow, auth);
			await auth.member.create({ email: ada });
			const after = await asked(flow, auth);

			await first.confirm();

			for (const issued of [second, after]) {
				expect(await rejection(issued.confirm())).toMatchObject({
					code: 'TOKEN_SPENT',
				});
			}
		});
	});
}

describe('signInCode with signUp, the attempts', () => {
	it('gives a code for nobody five attempts, and creates nobody from a wrong one', async () => {
		const { auth, store } = signUpApp();
		const issued = await auth.member.signInCode.request(ada);
		if (issued === null) throw new Error('expected a code');

		for (let left = 4; left >= 0; left -= 1) {
			expect(
				await rejection(
					auth.member.signInCode.confirm(issued.challenge, other(issued.code)),
				),
			).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: left });
		}

		expect(
			await rejection(
				auth.member.signInCode.confirm(issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(await store.users.findUserByLogin('member', ada)).toBeNull();
	});

	it('is throttled per address like any other', async () => {
		const { auth } = signUpApp();
		for (let asking = 0; asking < 5; asking += 1) {
			await auth.member.signInCode.request(ada);
		}

		expect(await rejection(auth.member.signInCode.request(ada))).toMatchObject({
			code: 'MAIL_THROTTLED',
		});
	});
});
