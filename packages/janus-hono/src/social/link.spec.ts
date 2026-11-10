import { describe, expect, it } from 'bun:test';
import {
	adaIdentity,
	callbackFor,
	cookieHeader,
	jar,
	setup,
} from '../../test/social';

async function member() {
	const harness = setup();
	const { auth } = harness;
	const { user } = await auth.signUp({
		email: 'grace@example.test',
		name: 'Grace',
		password: 'correct horse',
	});
	const signedIn = await auth.signIn({
		email: 'grace@example.test',
		password: 'correct horse',
	});
	const session = { [auth.cookie.name]: signedIn.token };
	return { ...harness, user, session };
}

describe('socialRoutes(): linking', () => {
	it('links an account through a round trip, then lists and unlinks it', async () => {
		const { auth, idp, routes, user, session } = await member();
		idp.answer('c1', { ...adaIdentity, email: null });

		const start = await routes.request(
			'/auth/social/idp/link?returnTo=/settings',
			{
				method: 'POST',
				headers: { cookie: cookieHeader(session) },
			},
		);
		expect(start.status).toBe(303);
		expect(start.headers.get('cache-control')).toBe('no-store');
		const flow = jar(start);
		expect(flow[auth.social.cookie.name]).toBeTruthy();

		const callback = await routes.request(
			callbackFor(start.headers.get('location') ?? '', 'c1'),
			{ headers: { cookie: cookieHeader({ ...session, ...flow }) } },
		);
		expect(callback.headers.get('location')).toBe('/settings');
		expect(jar(callback)[auth.social.cookie.name]).toBe('');
		const links = await auth.social.list(user);
		expect(links.map((link) => link.provider)).toEqual(['idp']);

		const unlink = await routes.request(
			`/auth/social/links/idp/${adaIdentity.accountId}`,
			{ method: 'DELETE', headers: { cookie: cookieHeader(session) } },
		);
		expect(unlink.status).toBe(204);
		const again = await routes.request(
			`/auth/social/links/idp/${adaIdentity.accountId}`,
			{ method: 'DELETE', headers: { cookie: cookieHeader(session) } },
		);
		expect(again.status).toBe(404);
		expect(await auth.social.list(user)).toEqual([]);
	});

	it('answers an anonymous request 401', async () => {
		const { routes } = await member();
		const link = await routes.request('/auth/social/idp/link', {
			method: 'POST',
		});
		expect(link.status).toBe(401);
		const unlink = await routes.request('/auth/social/links/idp/x', {
			method: 'DELETE',
		});
		expect(unlink.status).toBe(401);
	});

	it('asks for a step-up when the session is no longer fresh', async () => {
		const { routes, clock, session } = await member();
		clock.advance(11 * 60_000);
		for (const request of [
			routes.request('/auth/social/idp/link', {
				method: 'POST',
				headers: { cookie: cookieHeader(session) },
			}),
			routes.request('/auth/social/links/idp/x', {
				method: 'DELETE',
				headers: { cookie: cookieHeader(session) },
			}),
		]) {
			const response = await request;
			expect(response.status).toBe(403);
			expect(await response.json()).toEqual({ code: 'STEP_UP_REQUIRED' });
			expect(response.headers.getSetCookie()).toEqual([]);
		}
	});

	it('does not complete a link flow for somebody who is not signed in', async () => {
		const { auth, idp, routes, session } = await member();
		idp.answer('c1', adaIdentity);
		const start = await routes.request('/auth/social/idp/link', {
			method: 'POST',
			headers: { cookie: cookieHeader(session) },
		});
		const callback = await routes.request(
			callbackFor(start.headers.get('location') ?? '', 'c1'),
			{ headers: { cookie: cookieHeader(jar(start)) } },
		);
		expect(callback.headers.get('location')).toBe(
			'/?socialError=FLOW_MISMATCH',
		);
		expect(jar(callback)[auth.cookie.name]).toBeUndefined();
	});
});
