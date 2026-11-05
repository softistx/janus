import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	fakeProvider,
	password,
	social,
} from '../../../test/social';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

/** A signed-in `ada`, who has not linked anything. */
async function signedIn(harness = social()) {
	const { user, token } = await harness.auth.signUp({ ...ada, password });
	const current = await harness.auth.authenticate(
		new Headers({ authorization: `Bearer ${token}` }),
	);
	if (current === null) throw new Error('expected a session');
	return { ...harness, user, current };
}

const github = { accountId: 'gh-1', email: null, emailVerified: false };

describe('social.link', () => {
	it('links the account to the signed-in user, with no e-mail match required', async () => {
		const { auth, github: idp, current, user, received } = await signedIn();
		const start = await auth.social.link(current, {
			provider: 'github',
			returnTo: '/settings',
		});
		idp.answer('c1', github);
		received.length = 0;

		const result = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current,
		});

		expect(result).toMatchObject({
			status: 'linked',
			returnTo: '/settings',
			user: { id: user.id },
			link: { provider: 'github', accountId: 'gh-1', email: null },
		});
		expect(received.map((e) => [e.type, e.provider])).toEqual([
			['user.socialLinked', 'github'],
		]);
		expect(await auth.social.list(user)).toHaveLength(1);
	});

	it('is a link flow only for the user who started it', async () => {
		const { auth, github: idp, current } = await signedIn();
		const other = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password,
		});
		const otherCurrent = await auth.authenticate(
			new Headers({ authorization: `Bearer ${other.token}` }),
		);
		idp.answer('c1', github);

		for (const as of [otherCurrent, null, undefined]) {
			// A mismatch spends the flow: each attempt needs its own.
			const start = await auth.social.link(current, { provider: 'github' });
			expect(
				await rejection(
					auth.social.complete({
						callback: callbackOf(start, 'c1'),
						flow: start.flow,
						current: as,
					}),
				),
			).toMatchObject({ code: 'FLOW_MISMATCH' });
		}
		expect(idp.exchanged).toHaveLength(0);
	});

	it('answers linked, with no write and no event, for an account the user already has', async () => {
		const { auth, github: idp, current, received } = await signedIn();
		const link = async () => {
			const start = await auth.social.link(current, { provider: 'github' });
			idp.answer('c1', github);
			return auth.social.complete({
				callback: callbackOf(start, 'c1'),
				flow: start.flow,
				current,
			});
		};
		await link();
		received.length = 0;

		expect((await link()).status).toBe('linked');
		expect(received).toEqual([]);
	});

	it('refuses an account linked to another user (SOCIAL_ACCOUNT_TAKEN)', async () => {
		const harness = await signedIn();
		const { auth, github: idp, current } = harness;
		const other = await auth.signUp({
			email: 'g@example.test',
			name: 'G',
			password,
		});
		const otherCurrent = await auth.authenticate(
			new Headers({ authorization: `Bearer ${other.token}` }),
		);
		if (otherCurrent === null) throw new Error('session');
		const first = await auth.social.link(otherCurrent, { provider: 'github' });
		idp.answer('c1', github);
		await auth.social.complete({
			callback: callbackOf(first, 'c1'),
			flow: first.flow,
			current: otherCurrent,
		});

		const second = await auth.social.link(current, { provider: 'github' });
		idp.answer('c2', github);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(second, 'c2'),
					flow: second.flow,
					current,
				}),
			),
		).toMatchObject({
			code: 'SOCIAL_ACCOUNT_TAKEN',
			provider: 'github',
			flowSpent: true,
			returnTo: null,
		});
	});

	it('wants a fresh session: STEP_UP_REQUIRED past freshWithin', async () => {
		const { auth, current, clock } = await signedIn();
		clock.advance(10 * 60_000 + 1);

		expect(
			await rejection(auth.social.link(current, { provider: 'github' })),
		).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});

	it('honours freshWithin from the configuration', async () => {
		const idp = fakeProvider('google');
		const clock = fixedClock(Date.UTC(2026, 10, 4));
		const auth = janus({
			user: z.object({ email: z.email(), name: z.string() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
			clock,
			social: { providers: { google: idp.provider }, freshWithin: '1m' },
		});
		const { token } = await auth.signUp({ ...ada, password });
		const current = await auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('session');
		clock.advance(61_000);

		expect(
			await rejection(auth.social.link(current, { provider: 'google' })),
		).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});

	it('takes the session, not a bare user reference', async () => {
		const { auth, user } = await signedIn();

		// @ts-expect-error freshness is the session's: a UserRef is refused
		void auth.social.link(user, { provider: 'github' }).catch(() => undefined);
	});

	it('refuses an inactive user at the callback', async () => {
		const { auth, github: idp, current, user } = await signedIn();
		const start = await auth.social.link(current, { provider: 'github' });
		idp.answer('c1', github);
		await auth.setActive(user, false);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
					current,
				}),
			),
		).toMatchObject({ code: 'USER_INACTIVE' });
	});

	it('refuses a returnTo that leaves the site', async () => {
		const { auth, current } = await signedIn();

		expect(
			await rejection(
				auth.social.link(current, {
					provider: 'github',
					returnTo: '//evil.test',
				}),
			),
		).toMatchObject({ code: 'RETURN_TO_INVALID' });
	});

	it('cannot be completed as a sign-in', async () => {
		const { auth, github: idp, current } = await signedIn();
		const start = await auth.social.link(current, { provider: 'github' });
		idp.answer('c1', adaGoogle);
		const [secret = ''] = start.flow.split('.');
		const asSignIn = `${secret}.${Buffer.from(['user', 'github', '0', ''].join('\u0000')).toString('base64url')}`;

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: asSignIn,
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH' });
	});
});
