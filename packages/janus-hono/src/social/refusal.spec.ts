import { describe, expect, it } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { Hono } from 'hono';
import {
	adaIdentity,
	callbackFor,
	cookieHeader,
	jar,
	setup,
} from '../../test/social';
import { socialRoutes } from './routes';

async function started(returnTo = '/billing') {
	const harness = setup();
	const start = await harness.routes.request(
		`/auth/social/idp?returnTo=${returnTo}`,
	);
	return {
		...harness,
		start,
		location: start.headers.get('location') ?? '',
		cookies: jar(start),
	};
}

describe('socialRoutes(): the callback keeps or clears the flow cookie', () => {
	it('keeps the cookie on a forged callback with a wrong state, and the real one still works', async () => {
		const { auth, idp, routes, location, cookies } = await started();
		idp.answer('c1', adaIdentity);
		const headers = { cookie: cookieHeader(cookies) };

		const forged = await routes.request(
			'/auth/social/idp/callback?code=c1&state=forged',
			{ headers },
		);
		expect(forged.status).toBe(302);
		// no returnTo comes out of a forged callback: the default path
		expect(forged.headers.get('location')).toBe('/?socialError=FLOW_MISMATCH');
		expect(forged.headers.getSetCookie().join('\n')).not.toContain(
			auth.social.cookie.name,
		);

		const real = await routes.request(callbackFor(location, 'c1'), { headers });
		expect(real.headers.get('location')).toBe('/billing');
		expect(jar(real)[auth.cookie.name]).toBeTruthy();
	});

	it('keeps the cookie when the visitor has none', async () => {
		const { routes, auth } = await started();
		const none = await routes.request(
			'/auth/social/idp/callback?code=c1&state=x',
		);
		expect(none.headers.get('location')).toBe('/?socialError=FLOW_MISMATCH');
		expect(none.headers.getSetCookie().join('\n')).not.toContain(
			auth.social.cookie.name,
		);
	});

	it('clears the cookie and redirects to the flow returnTo when the provider fails', async () => {
		const { auth, idp, routes, location, cookies } = await started();
		idp.answer('c1', new Error('access_denied: secret detail'));
		const response = await routes.request(callbackFor(location, 'c1'), {
			headers: { cookie: cookieHeader(cookies) },
		});
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe(
			'/billing?socialError=PROVIDER_ERROR',
		);
		expect(jar(response)[auth.social.cookie.name]).toBe('');
		expect(await response.text()).toBe('');
		expect(response.headers.get('location')).not.toContain('secret');
	});

	it("answers SOCIAL_STEP_UP_UNMET as the visitor's refusal: a redirect, never a 500", async () => {
		const { auth, idp, routes, location, cookies } = await started();
		// What the core raises when a flow asked for a step-up the identity does not prove.
		idp.answer(
			'c1',
			new SocialError('SOCIAL_STEP_UP_UNMET', 'step-up not proven', {
				provider: 'idp',
				reason: 'acr',
				returnTo: '/billing',
				flowSpent: true,
			}),
		);
		const response = await routes.request(callbackFor(location, 'c1'), {
			headers: { cookie: cookieHeader(cookies) },
		});
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe(
			'/billing?socialError=SOCIAL_STEP_UP_UNMET',
		);
		expect(jar(response)[auth.social.cookie.name]).toBe('');
		expect(response.headers.get('location')).not.toContain('acr');
	});

	it('clears the cookie and refuses a replayed callback as expired', async () => {
		const { idp, routes, location, cookies } = await started();
		idp.answer('c1', adaIdentity);
		const headers = { cookie: cookieHeader(cookies) };
		await routes.request(callbackFor(location, 'c1'), { headers });
		const replay = await routes.request(callbackFor(location, 'c1'), {
			headers,
		});
		expect(replay.headers.get('location')).toBe('/?socialError=FLOW_EXPIRED');
	});

	it('refuses an unverified e-mail sign-up with the code in the query', async () => {
		const { idp, routes, location, cookies } = await started(
			encodeURIComponent('/billing?plan=pro#top'),
		);
		idp.answer('c1', { ...adaIdentity, emailVerified: false });
		const response = await routes.request(callbackFor(location, 'c1'), {
			headers: { cookie: cookieHeader(cookies) },
		});
		expect(response.headers.get('location')).toBe(
			'/billing?plan=pro&socialError=EMAIL_UNVERIFIED#top',
		);
	});

	it('hands a refusal to onRefusal with the safe location', async () => {
		const { auth, idp } = setup();
		const seen: { code?: string; location?: string } = {};
		const routes = new Hono().route(
			'/s',
			socialRoutes(auth, {
				onSecondFactor: (c) => c.text('2fa'),
				defaultReturnTo: '/home',
				onRefusal: (c, error, location) => {
					seen.code = error.code;
					seen.location = location;
					return c.text('refused', 403);
				},
			}),
		);
		idp.answer('c1', new Error('boom'));
		const start = await routes.request('/s/idp');
		const callback = await routes.request(
			callbackFor(start.headers.get('location') ?? '', 'c1').replace(
				'/auth/social',
				'/s',
			),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.status).toBe(403);
		expect(seen).toEqual({
			code: 'PROVIDER_ERROR',
			location: '/home?socialError=PROVIDER_ERROR',
		});
	});

	it('answers an outage during the callback 503, never a redirect', async () => {
		const { idp, routes, outage, location, cookies } = await started();
		idp.answer('c1', adaIdentity);
		outage.redeem = true;
		const response = await routes.request(callbackFor(location, 'c1'), {
			headers: { cookie: cookieHeader(cookies) },
		});
		expect(response.status).toBe(503);
		expect(response.headers.get('location')).toBeNull();
	});
});

describe('socialRoutes(): what is a refusal', () => {
	it('lets an error that is not a visitor refusal reach app.onError', async () => {
		const { auth, idp } = setup();
		const real = auth.social.complete.bind(auth.social);
		const broken = {
			...auth,
			social: {
				...auth.social,
				complete: async (...args: Parameters<typeof real>) => {
					await real(...args);
					throw new TypeError('a bug');
				},
			},
		};
		const app = new Hono().route(
			'/s',
			socialRoutes(broken, { onSecondFactor: (c) => c.text('2fa') }),
		);
		const seen: Error[] = [];
		app.onError((error, c) => {
			seen.push(error);
			return c.text('boom', 500);
		});
		idp.answer('c1', adaIdentity);
		const start = await app.request('/s/idp');
		const callback = await app.request(
			callbackFor(start.headers.get('location') ?? '', 'c1').replace(
				'/auth/social',
				'/s',
			),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.status).toBe(500);
		expect(callback.headers.get('location')).toBeNull();
		expect(seen[0]).toBeInstanceOf(TypeError);
	});
});
