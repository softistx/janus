import { describe, expect, it } from 'bun:test';
import { rejection } from '../../test/rejection';
import { liveApp } from './live-all.fixtures';

describe("magicLink with live: 'all'", () => {
	it.each([0, 1])(
		'leaves both links of two requests at once confirmable (%i followed)',
		async (followed) => {
			const { signUp, auth, link } = liveApp();
			await signUp();
			const issued = await Promise.all([link(), link()]);

			const picked = issued[followed] as (typeof issued)[number];
			expect((await auth.patient.magicLink.confirm(picked.token)).status).toBe(
				'signedIn',
			);
		},
	);

	it('does not cancel a link when another is asked for later', async () => {
		const { signUp, auth, link } = liveApp();
		await signUp();
		const first = await link();
		await link();

		expect((await auth.patient.magicLink.confirm(first.token)).status).toBe(
			'signedIn',
		);
	});

	it('spends the other links once one is followed, and no code', async () => {
		const { signUp, auth, link, code } = liveApp();
		await signUp();
		const [first, second, third] = [await link(), await link(), await link()];
		const typed = await code();

		await auth.patient.magicLink.confirm(second.token);

		for (const one of [first, third]) {
			expect(
				await rejection(auth.patient.magicLink.confirm(one.token)),
			).toMatchObject({ code: 'TOKEN_SPENT' });
		}
		expect(
			(await auth.patient.signInCode.confirm(typed.challenge, typed.code))
				.status,
		).toBe('signedIn');
	});

	it('refuses every pending link of a deactivated user, or of an address they left', async () => {
		const { signUp, auth, link } = liveApp();
		const { user } = await signUp();
		const left = await link();
		await auth.patient.update(user, { email: 'lovelace@example.test' });
		expect(
			await rejection(auth.patient.magicLink.confirm(left.token)),
		).toMatchObject({ code: 'TOKEN_SPENT' });

		await auth.patient.update(user, { email: 'ada@example.test' });
		const held = await link();
		await auth.patient.setActive(user, false);
		expect(
			await rejection(auth.patient.magicLink.confirm(held.token)),
		).toMatchObject({ code: 'USER_INACTIVE' });
	});

	it("keeps only the latest under 'latest', the default, whatever the codes keep", async () => {
		const { signUp, auth, link } = liveApp({ codes: 'all', links: 'latest' });
		await signUp();
		const first = await link();
		await link();

		expect(
			await rejection(auth.patient.magicLink.confirm(first.token)),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});
});
