import { describe, expect, it } from 'bun:test';
import { password } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { ada, asked, flows, kinds, signUpApp } from './email-sign-up.fixtures';

const spent = { code: 'TOKEN_SPENT' };
const grace = 'grace@example.test';

for (const [name, flow] of kinds) {
	describe(`revokeEmailSignIns, a ${name}`, () => {
		it('spends what was sent before its user existed', async () => {
			const { auth } = signUpApp();
			const before = await asked(flow, auth);

			await auth.member.revokeEmailSignIns(ada);

			expect(await rejection(before.confirm())).toMatchObject(spent);
			expect(await auth.member.findByEmail(ada)).toBeNull();
		});

		it('spends what was sent both before and after its user existed', async () => {
			const { auth } = signUpApp({ live: 'all' });
			const before = await asked(flow, auth);
			await auth.member.create({ email: ada });
			const after = await asked(flow, auth);

			await auth.member.revokeEmailSignIns(ada);

			for (const issued of [before, after]) {
				expect(await rejection(issued.confirm())).toMatchObject(spent);
			}
		});

		it('keeps them spent for a user deactivated, revoked and let back', async () => {
			const { auth } = signUpApp({ live: 'all' });
			const before = await asked(flow, auth);
			const member = await auth.member.create({ email: ada });
			const after = await asked(flow, auth);
			const inactive = await auth.member.setActive(member, false);

			await auth.member.revokeEmailSignIns(ada);
			await auth.member.setActive(inactive, true);

			for (const issued of [before, after]) {
				expect(await rejection(issued.confirm())).toMatchObject(spent);
			}
		});

		it('spends what would create a deleted user again', async () => {
			const { auth } = signUpApp();
			const before = await asked(flow, auth);
			await auth.member.delete(await auth.member.create({ email: ada }));

			await auth.member.revokeEmailSignIns(ada);

			expect(await rejection(before.confirm())).toMatchObject(spent);
			expect(await auth.member.findByEmail(ada)).toBeNull();
		});

		it('reads the address as a request does', async () => {
			const { auth } = signUpApp();
			const before = await asked(flow, auth, 'ADA@Example.test ');

			await auth.member.revokeEmailSignIns('  Ada@EXAMPLE.test ');

			expect(await rejection(before.confirm())).toMatchObject(spent);
		});

		it("leaves another address's alone", async () => {
			const { auth } = signUpApp();
			const hers = await asked(flow, auth, grace);

			await auth.member.revokeEmailSignIns(ada);

			expect((await hers.confirm()).created).toBe(true);
		});

		it('is no block: one asked for afterwards works', async () => {
			const { auth } = signUpApp();
			await auth.member.revokeEmailSignIns(ada);

			expect((await (await asked(flow, auth)).confirm()).created).toBe(true);
		});
	});
}

describe('revokeEmailSignIns, what it answers', () => {
	it('answers nothing alike for every address', async () => {
		const { auth } = signUpApp({
			signUp: ({ email }) => email !== 'refused@example.test',
		});
		await auth.member.create({ email: ada });
		await auth.member.setActive(
			await auth.member.create({ email: grace }),
			false,
		);

		for (const address of [
			ada,
			grace,
			'nobody@example.test',
			'refused@example.test',
			'a<victim@example.test>',
			'no address',
			'',
			'a\u0000b@example.test',
			'\ud800@example.test',
		]) {
			expect(await auth.member.revokeEmailSignIns(address)).toBeUndefined();
		}
	});

	it('ends what was sent while the type still signed up', async () => {
		const on = signUpApp();
		const before = await asked(flows.magicLink, on.auth);
		const off = signUpApp({ store: on.store, signUp: false });

		await off.auth.member.revokeEmailSignIns(ada);

		expect(await rejection(before.confirm())).toMatchObject(spent);
	});

	it('ends no session and no token of another kind', async () => {
		const { auth } = signUpApp();
		const { user, token } = await auth.member.signUp({ email: ada, password });
		const reset = await auth.member.resetPassword.request(ada);
		const verify = await auth.member.verifyEmail.send(user);
		if (reset === null) throw new Error('expected a reset token');

		await auth.member.revokeEmailSignIns(ada);

		expect(
			await auth.authenticate(
				new Request('http://app.test', {
					headers: { authorization: `Bearer ${token}` },
				}),
			),
		).not.toBeNull();
		await auth.member.verifyEmail.confirm(verify.token);
		await auth.member.resetPassword.confirm(reset.token, password);
	});
});
