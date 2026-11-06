import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { ada, callbackOf, password, social } from '../../../test/social';

const github = { accountId: 'gh-1', email: null, emailVerified: false };

async function signedIn() {
	const harness = social();
	const { user, token } = await harness.auth.signUp({ ...ada, password });
	const current = await harness.auth.authenticate(
		new Headers({ authorization: `Bearer ${token}` }),
	);
	if (current === null) throw new Error('expected a session');
	return { ...harness, user, current };
}

describe('social.complete: purpose', () => {
	it('refuses a sign-in flow where a link is expected, before any sign-in or link', async () => {
		const { auth, github: idp, current, user } = await signedIn();
		const start = await auth.social.start({ provider: 'github' });
		idp.answer('c1', github);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
					current,
					purpose: 'link',
				}),
			),
		).toMatchObject({ code: 'FLOW_PURPOSE_MISMATCH', flowSpent: true });
		expect(idp.exchanged).toHaveLength(0);
		expect(await auth.social.list(user)).toHaveLength(0);
		// Spent: the same flow no longer signs in either.
		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
	});

	it('refuses a link flow where a sign-in is expected, even with the user passed', async () => {
		const { auth, github: idp, current, user } = await signedIn();
		const start = await auth.social.link(current, { provider: 'github' });
		idp.answer('c1', github);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
					current,
					purpose: 'signIn',
				}),
			),
		).toMatchObject({ code: 'FLOW_PURPOSE_MISMATCH', flowSpent: true });
		expect(idp.exchanged).toHaveLength(0);
		expect(await auth.social.list(user)).toHaveLength(0);
	});

	it('accepts a flow of the expected kind, and either kind when none is named', async () => {
		const { auth, github: idp, current, user } = await signedIn();
		const link = await auth.social.link(current, { provider: 'github' });
		idp.answer('c1', github);
		expect(
			(
				await auth.social.complete({
					callback: callbackOf(link, 'c1'),
					flow: link.flow,
					current,
					purpose: 'link',
				})
			).status,
		).toBe('linked');
		expect(await auth.social.list(user)).toHaveLength(1);

		const start = await auth.social.start({ provider: 'github' });
		idp.answer('c2', github);
		expect(
			(
				await auth.social.complete({
					callback: callbackOf(start, 'c2'),
					flow: start.flow,
					purpose: 'signIn',
				})
			).status,
		).toBe('signedIn');
	});

	it('rejects a purpose that is neither', async () => {
		const { auth, current } = await signedIn();
		const start = await auth.social.link(current, { provider: 'github' });
		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
					current,
					purpose: 'both' as never,
				}),
			),
		).toBeInstanceOf(TypeError);
	});
});
