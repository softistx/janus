import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import { ada, bearer, cookie, password, setup } from '../test/app';
import { bodyOf, janusErrors } from './errors';
import { fresh } from './fresh';
import { session } from './session';

async function app() {
	const context = setup();
	const { auth, clock } = context;
	const { token: sessionToken, user } = await auth.patient.signUp({
		...ada,
		password,
	});
	const proof = await auth.patient.verifyEmail.send(user);
	await auth.patient.verifyEmail.confirm(proof.token);
	const current = await auth.authenticate(bearer(sessionToken).headers);
	if (current === null) throw new Error('expected a session');
	const { token: keyToken, apiKey } = await auth.apiKeys.create(current, {
		name: 'CI',
		lifetime: '30d',
	});
	// The guide's recipe: a counter keyed on the key's id.
	const limit = { hits: new Map<string, number>(), max: 2 };

	const routes = new Hono()
		.get('/plain', session(auth), (c) =>
			c.json({ user: c.var.user?.id ?? null }),
		)
		.get('/keyed', session(auth, { apiKey: true }), (c) =>
			c.json({
				user: c.var.user?.id ?? null,
				via: c.var.principal?.via ?? null,
				apiKey: c.var.apiKey?.id ?? null,
				session: c.var.session?.id ?? null,
			}),
		)
		.get('/required', session(auth, { apiKey: true, required: true }), (c) =>
			c.json({ via: c.var.principal.via, user: c.var.user.id }),
		)
		.delete(
			'/account',
			session(auth, { apiKey: true, required: true }),
			fresh('10m', { clock }),
			(c) => c.body(null, 204),
		)
		.get(
			'/limited',
			session(auth, { apiKey: true, required: true }),
			async (c, next) => {
				const { principal } = c.var;
				if (principal.via !== 'apiKey') return next();
				const count = (limit.hits.get(principal.apiKey.id) ?? 0) + 1;
				limit.hits.set(principal.apiKey.id, count);
				if (count > limit.max) return c.body(null, 429);
				return next();
			},
			(c) => c.body(null, 204),
		)
		.post('/keys', session(auth, { required: true }), async (c) => {
			const principal = await auth.authenticate(c.req.raw);
			if (principal === null) return c.body(null, 401);
			const created = await auth.apiKeys.create(principal, {
				name: 'second',
				lifetime: '30d',
			});
			return c.json({ id: created.apiKey.id });
		});
	routes.onError(janusErrors());
	return { ...context, routes, keyToken, sessionToken, user, apiKey, limit };
}

describe('session(auth, { apiKey: true })', () => {
	it('accepts a key as its user, with no session', async () => {
		const { routes, keyToken, user, apiKey } = await app();

		const response = await routes.request('/keyed', bearer(keyToken));
		expect(await response.json()).toEqual({
			user: user.id,
			via: 'apiKey',
			apiKey: apiKey.id,
			session: null,
		});
	});

	it('keeps c.var.session for a session caller, and a null key', async () => {
		const { routes, sessionToken, user } = await app();

		const body = await (
			await routes.request('/keyed', bearer(sessionToken))
		).json();
		expect(body).toMatchObject({ user: user.id, via: 'session', apiKey: null });
		expect(body.session).not.toBeNull();
	});

	it('sets principal and apiKey to null for an anonymous request', async () => {
		const { routes } = await app();

		expect(await (await routes.request('/keyed')).json()).toEqual({
			user: null,
			via: null,
			apiKey: null,
			session: null,
		});
	});

	it('answers a key 401 on a route that did not opt in, and a revoked key 401 where required', async () => {
		const { routes, auth, keyToken, apiKey } = await app();

		expect(
			await (await routes.request('/plain', bearer(keyToken))).json(),
		).toEqual({
			user: null,
		});
		expect((await routes.request('/required', bearer(keyToken))).status).toBe(
			200,
		);
		await auth.apiKeys.revoke(apiKey.id);
		expect((await routes.request('/required', bearer(keyToken))).status).toBe(
			401,
		);
	});

	for (const [route, present] of [
		['the session cookie', cookie],
		[
			'X-Session-Token',
			(token: string) => ({ headers: { 'x-session-token': token } }),
		],
	] as const) {
		it(`answers a key in ${route} anonymous, and a session token there as before`, async () => {
			const { routes, keyToken, sessionToken, user } = await app();

			const keyed = await routes.request('/keyed', present(keyToken));
			expect(await keyed.json()).toEqual({
				user: null,
				via: null,
				apiKey: null,
				session: null,
			});
			expect(
				(await routes.request('/required', present(keyToken))).status,
			).toBe(401);

			const viaSession = await routes.request('/keyed', present(sessionToken));
			expect(await viaSession.json()).toMatchObject({
				user: user.id,
				via: 'session',
				apiKey: null,
			});
		});
	}

	it('refuses a key on fresh() with STEP_UP_REQUIRED, a recent session passes', async () => {
		const { routes, keyToken, sessionToken } = await app();

		const refused = await routes.request('/account', {
			method: 'DELETE',
			...bearer(keyToken),
		});
		expect(refused.status).toBe(403);
		expect(await refused.json()).toEqual({ code: 'STEP_UP_REQUIRED' });

		const allowed = await routes.request('/account', {
			method: 'DELETE',
			...bearer(sessionToken),
		});
		expect(allowed.status).toBe(204);
	});

	it('lets a limiter key on principal.apiKey.id', async () => {
		const { routes, keyToken, limit, apiKey } = await app();

		const statuses: number[] = [];
		for (let i = 0; i < 3; i++) {
			statuses.push(
				(await routes.request('/limited', bearer(keyToken))).status,
			);
		}
		expect(statuses).toEqual([204, 204, 429]);
		expect([...limit.hits.keys()]).toEqual([apiKey.id]);
	});
});

describe('API key errors', () => {
	it('carry maxActive on API_KEY_LIMIT, as a 409', async () => {
		const { routes, sessionToken } = await app();

		const response = await routes.request('/keys', {
			method: 'POST',
			...bearer(sessionToken),
		});
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			code: 'API_KEY_LIMIT',
			maxActive: 1,
		});
	});

	it('carry field on API_KEY_INVALID, as a 400', async () => {
		const { auth, sessionToken, apiKey } = await app();
		await auth.apiKeys.revoke(apiKey.id);
		const current = await auth.authenticate(bearer(sessionToken).headers);
		if (current === null) throw new Error('expected a session');
		const failure = await auth.apiKeys
			.create(current, { name: '', lifetime: '30d' })
			.catch((error: unknown) => error);

		const routes = new Hono().get('/', () => {
			throw failure;
		});
		routes.onError(janusErrors());
		const response = await routes.request('/');
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
		expect(bodyOf(failure as never)).toEqual({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
	});
});
