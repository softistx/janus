import { describe, expect, it } from 'bun:test';
import {
	activateSecondFactor,
	adaIdentity,
	callbackFor,
	cookieHeader,
	jar,
	setup,
} from '../../test/social';

describe('socialRoutes(): sign-in round trip', () => {
	it('redirects to the provider with the flow cookie, then signs in on the callback', async () => {
		const { auth, idp, routes } = setup();
		idp.answer('c1', adaIdentity);

		const start = await routes.request('/auth/social/idp?returnTo=/billing');
		expect(start.status).toBe(302);
		expect(start.headers.get('cache-control')).toBe('no-store');
		const location = start.headers.get('location') ?? '';
		expect(location).toStartWith('https://idp.test/authorize?state=');

		const flowCookie = start.headers.getSetCookie()[0] ?? '';
		expect(flowCookie).toStartWith(`${auth.social.cookie.name}=`);
		expect(flowCookie).toContain('HttpOnly');
		expect(flowCookie).toContain('SameSite=Lax');
		expect(flowCookie).not.toContain('SameSite=Strict');

		const callback = await routes.request(callbackFor(location, 'c1'), {
			headers: { cookie: cookieHeader(jar(start)) },
		});
		expect(callback.status).toBe(302);
		expect(callback.headers.get('cache-control')).toBe('no-store');
		expect(callback.headers.get('location')).toBe('/billing');
		const cookies = jar(callback);
		// the flow cookie is cleared, the session cookie is set
		expect(cookies[auth.social.cookie.name]).toBe('');
		expect(cookies[auth.cookie.name]).toBeTruthy();

		const who = await routes.request('/whoami', {
			headers: { cookie: cookieHeader(cookies) },
		});
		expect(await who.json()).toEqual({ user: 'ada@example.test' });
	});

	it('names the cookie after social.cookie.name, __Host- included', async () => {
		const { auth, routes } = setup({ secure: true });
		expect(auth.social.cookie.name).toBe('__Host-janus-social-flow');
		const start = await routes.request('/auth/social/idp');
		expect(start.headers.getSetCookie()[0]).toStartWith(
			'__Host-janus-social-flow=',
		);
		expect(start.headers.getSetCookie()[0]).toContain('Secure');
	});

	it('lands on the default path when the flow had no returnTo', async () => {
		const { idp, routes } = setup();
		idp.answer('c1', adaIdentity);
		const start = await routes.request('/auth/social/idp');
		const callback = await routes.request(
			callbackFor(start.headers.get('location') ?? '', 'c1'),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.headers.get('location')).toBe('/');
	});

	it('refuses a bad returnTo at the start, as the core does', async () => {
		const { routes } = setup();
		const start = await routes.request('/auth/social/idp?returnTo=//evil.test');
		expect(start.status).toBe(400);
		expect(await start.json()).toEqual({ code: 'RETURN_TO_INVALID' });
		expect(start.headers.getSetCookie()).toEqual([]);
	});

	it('answers an unknown provider 404', async () => {
		const { routes } = setup();
		const start = await routes.request('/auth/social/nope');
		expect(start.status).toBe(404);
	});

	it('answers an outage 503, not a redirect', async () => {
		const { routes, outage } = setup();
		outage.on = true;
		const start = await routes.request('/auth/social/idp');
		expect(start.status).toBe(503);
		expect(start.headers.get('location')).toBeNull();
	});
});

describe('socialRoutes(): a user with a second factor', () => {
	it('calls onSecondFactor, clears the flow cookie and sets no session cookie', async () => {
		const { auth, idp, clock, routes, seen } = setup({ secondFactor: true });
		idp.answer('c1', adaIdentity);
		idp.answer('c2', adaIdentity);
		const first = await routes.request('/auth/social/idp');
		const signedUp = await routes.request(
			callbackFor(first.headers.get('location') ?? '', 'c1'),
			{ headers: { cookie: cookieHeader(jar(first)) } },
		);
		expect(signedUp.status).toBe(302);
		const current = await auth.authenticate(
			new Request('http://app.test/', {
				headers: { cookie: cookieHeader(jar(signedUp)) },
			}),
		);
		if (current === null) throw new Error('expected a session');
		await activateSecondFactor(auth, current.user, clock.now().getTime());

		const start = await routes.request('/auth/social/idp?returnTo=/billing');
		const callback = await routes.request(
			callbackFor(start.headers.get('location') ?? '', 'c2'),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);

		expect(callback.status).toBe(202);
		expect(callback.headers.get('cache-control')).toBe('no-store');
		expect(await callback.text()).toBe('second factor');
		expect(seen.challenge).toBeTruthy();
		const cookies = jar(callback);
		expect(cookies[auth.social.cookie.name]).toBe('');
		expect(cookies[auth.cookie.name]).toBeUndefined();
	});
});
