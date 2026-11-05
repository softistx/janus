import { describe, expect, it } from 'bun:test';
import {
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
