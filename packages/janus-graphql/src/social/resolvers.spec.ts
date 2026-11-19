import { describe, expect, it } from 'bun:test';
import { socialResolvers } from './index';
import {
	activateSecondFactor,
	ada,
	COMPLETE,
	callback,
	cookieOf,
	LINK,
	START,
	setup,
	signedUpWithPassword,
} from './resolvers.fixtures';

describe('socialResolvers', () => {
	it('starts a flow: the url, the flow and its expiry, and no cookie', async () => {
		const h = setup();
		const { body, cookies, headers } = await h.ask(
			START,
			{},
			{ p: 'google', r: '/home' },
		);
		expect(headers.get('cache-control')).toBe('no-store');
		const start = body.data?.['socialSignInStart'];
		expect(start.url).toStartWith('https://google.test/authorize?state=');
		expect(start.flow.length).toBeGreaterThan(20);
		expect(new Date(start.expiresAt).getTime()).toBeGreaterThan(
			Date.UTC(2026, 10, 4),
		);
		expect(cookies).toEqual([]);
	});

	it('starts a flow for a context with no request, and throws nothing', async () => {
		const h = setup();
		const resolvers = socialResolvers({ auth: h.auth });
		const start = await resolvers.Mutation.socialSignInStart(null, {
			provider: 'google',
		});
		expect(start.flow.length).toBeGreaterThan(20);
	});

	it('completes a sign-up: a session cookie that signs the next request in', async () => {
		const h = setup();
		const { flow, url } = await callback(h, ada, '/home');
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		expect(done.body.data?.['socialSignInComplete']).toMatchObject({
			__typename: 'SocialSignedIn',
			created: true,
			replaced: false,
			returnTo: '/home',
			user: { email: 'ada@example.test' },
		});
		expect(done.cookies).toHaveLength(1);
		expect(done.cookies[0]).toStartWith(`${h.auth.cookie.name}=`);
		expect(done.cookies[0]).toContain('HttpOnly');

		const links = await h.ask('{ socialLinks { provider email } }', {
			cookie: cookieOf(done.cookies),
		});
		expect(links.body.data?.['socialLinks']).toEqual([
			{ provider: 'google', email: 'ada@example.test' },
		]);
	});

	it('answers replaced: true when the sign-in took over an unverified holder of the e-mail', async () => {
		const h = setup({ replace: true });
		await h.auth.signUp({
			email: 'ada@example.test',
			name: 'Not Ada',
			password: 'correct horse battery staple',
		});
		const { flow, url } = await callback(h, ada, '/home');
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		expect(done.body.data?.['socialSignInComplete']).toMatchObject({
			__typename: 'SocialSignedIn',
			created: false,
			linked: true,
			replaced: true,
		});
	});

	it('answers no token by default, so the cookie stays the hand-over', async () => {
		const h = setup();
		const { flow, url } = await callback(h, ada, '/home');
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		expect(done.body.data?.['socialSignInComplete'].token).toBeNull();
		expect(done.cookies).toHaveLength(1);
		expect(done.headers.get('cache-control')).toBeNull();
	});

	it('with answerToken, answers the session token and sets no cookie', async () => {
		const h = setup({ answerToken: true });
		const { flow, url } = await callback(h, ada, '/home');
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		const signedIn = done.body.data?.['socialSignInComplete'];
		expect(signedIn.__typename).toBe('SocialSignedIn');
		expect(typeof signedIn.token).toBe('string');
		expect(done.cookies).toEqual([]);
		expect(done.headers.get('cache-control')).toBe('no-store');

		const links = await h.ask('{ socialLinks { provider } }', {
			cookie: `${h.auth.cookie.name}=${signedIn.token}`,
		});
		expect(links.body.data?.['socialLinks']).toEqual([{ provider: 'google' }]);
	});

	it('links an account to a signed-in user, and unlinks it', async () => {
		const h = setup();
		const { session } = await signedUpWithPassword(h);
		const cookie = { cookie: `${h.auth.cookie.name}=${session}` };

		const link = await h.ask(LINK, cookie);
		const start = link.body.data?.['linkSocial'];
		expect(link.headers.get('cache-control')).toBe('no-store');
		h.google.answers.set('c2', ada);
		const state = new URL(start.url).searchParams.get('state');
		const done = await h.ask(COMPLETE, cookie, {
			u: `https://app.test/cb?code=c2&state=${state}`,
			f: start.flow,
		});
		const linked = done.body.data?.['socialSignInComplete'];
		expect(linked.__typename).toBe('SocialLinked');
		expect(linked.returnTo).toBe('/settings');
		expect(linked.link.accountId).toBe(ada.accountId);
		expect(done.cookies).toEqual([]);

		const unlink = await h.ask(
			`mutation { unlinkSocial(provider: "google", accountId: "${ada.accountId}") }`,
			cookie,
		);
		expect(unlink.body.data?.['unlinkSocial']).toBe(true);
		expect(
			(await h.ask('{ socialLinks { provider } }', cookie)).body.data?.[
				'socialLinks'
			],
		).toEqual([]);
	});

	it('refuses linkSocial, unlinkSocial and socialLinks to an anonymous request: 401', async () => {
		const h = setup();
		for (const query of [
			LINK,
			'mutation { unlinkSocial(provider: "google", accountId: "x") }',
			'{ socialLinks { provider } }',
		]) {
			const { status, body } = await h.ask(query);
			expect(status).toBe(401);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
		}
	});

	it('asks a step-up of a session older than ten minutes: 403 STEP_UP_REQUIRED', async () => {
		const h = setup();
		const { session } = await signedUpWithPassword(h);
		h.clock.advance(11 * 60_000);
		const { status, body } = await h.ask(LINK, {
			cookie: `${h.auth.cookie.name}=${session}`,
		});
		expect(status).toBe(403);
		expect(body.errors?.[0]?.extensions?.['code']).toBe('STEP_UP_REQUIRED');
	});

	it('maps a second factor to SocialSecondFactor, with no session cookie', async () => {
		const h = setup({ secondFactor: true });
		const first = await callback(h, ada, '/home');
		await h.ask(COMPLETE, {}, { u: first.url, f: first.flow });
		const user = await h.auth.findByEmail(ada.email as string);
		if (user === null) throw new Error('expected the signed-up user');
		await activateSecondFactor(h, user);

		const again = await callback(h, ada, '/home');
		const { body, cookies, headers } = await h.ask(
			COMPLETE,
			{},
			{ u: again.url, f: again.flow },
		);
		expect(headers.get('cache-control')).toBe('no-store');

		const done = body.data?.['socialSignInComplete'];
		expect(done).toMatchObject({
			__typename: 'SocialSecondFactor',
			returnTo: '/home',
		});
		expect(done.challenge.length).toBeGreaterThan(20);
		expect(new Date(done.expiresAt).getTime()).toBeGreaterThan(
			Date.UTC(2026, 10, 4),
		);
		expect(done.methods).toEqual(['totp']);
		expect(done.passkeyOptions).toBeNull();
		expect(cookies).toEqual([]);
	});

	it('refuses the last way to sign in: 409 LAST_SIGN_IN_METHOD', async () => {
		const h = setup();
		const { flow, url } = await callback(h, ada);
		const done = await h.ask(COMPLETE, {}, { u: url, f: flow });
		const { status, body } = await h.ask(
			`mutation { unlinkSocial(provider: "google", accountId: "${ada.accountId}") }`,
			{ cookie: cookieOf(done.cookies) },
		);
		expect(status).toBe(409);
		expect(body.errors?.[0]?.extensions?.['code']).toBe('LAST_SIGN_IN_METHOD');
	});
});
