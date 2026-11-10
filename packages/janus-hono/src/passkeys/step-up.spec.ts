import { describe, expect, it } from 'bun:test';
import {
	assertionOf,
	json,
	MINUTE,
	registerThrough,
	setup,
	withTotp,
} from '../../test/passkeys';

type Issued = {
	challenge: string;
	options: Record<string, unknown>;
	expiresAt: string;
};

/** Ada with a passkey and a session that has gone stale. */
async function stale() {
	const context = setup();
	const { cookie } = await withTotp(context);
	await registerThrough(context, cookie);
	context.clock.advance(11 * MINUTE);
	return { ...context, cookie };
}

describe('passkeyRoutes(): step-up', () => {
	it('issues options, confirms the assertion and makes the session fresh again', async () => {
		const { routes, cookie } = await stale();
		// stale: registering is refused
		const refused = await registerThrough(
			{ routes } as never,
			cookie,
			'cred-2',
		);
		expect(refused.status).toBe(403);

		const request = await routes.request(
			'/auth/passkeys/step-up',
			json({}, cookie),
		);
		expect(request.status).toBe(200);
		expect(request.headers.get('cache-control')).toBe('no-store');
		const issued = (await request.json()) as Issued;
		expect(issued.options['allowCredentials']).toEqual(['cred-1']);

		const confirmed = await routes.request(
			'/auth/passkeys/step-up/confirm',
			json(
				{
					challenge: issued.challenge,
					assertion: assertionOf(issued.options, 'cred-1'),
				},
				cookie,
			),
		);
		expect(confirmed.status).toBe(204);

		const registered = await registerThrough(
			{ routes } as never,
			cookie,
			'cred-2',
		);
		expect(registered.status).toBe(201);
	});

	it('counts a wrong assertion: 401 CODE_INVALID with attemptsLeft, the session stays stale', async () => {
		const { routes, cookie } = await stale();
		const issued = (await (
			await routes.request('/auth/passkeys/step-up', json({}, cookie))
		).json()) as Issued;
		const response = await routes.request(
			'/auth/passkeys/step-up/confirm',
			json(
				{
					challenge: issued.challenge,
					assertion: assertionOf(issued.options, 'someone-else'),
				},
				cookie,
			),
		);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			code: 'CODE_INVALID',
			attemptsLeft: 4,
		});
		const registered = await registerThrough(
			{ routes } as never,
			cookie,
			'cred-2',
		);
		expect(registered.status).toBe(403);
	});

	it('answers 409 SECOND_FACTOR_NOT_ENROLLED for a user with no passkey', async () => {
		const context = setup();
		const { cookie } = await withTotp(context);
		const response = await context.routes.request(
			'/auth/passkeys/step-up',
			json({}, cookie),
		);
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			code: 'SECOND_FACTOR_NOT_ENROLLED',
		});
	});

	it('answers 400 TOKEN_UNKNOWN for a challenge that was never issued', async () => {
		const { routes, cookie } = await stale();
		const response = await routes.request(
			'/auth/passkeys/step-up/confirm',
			json({ challenge: 'made-up', assertion: {} }, cookie),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ code: 'TOKEN_UNKNOWN' });
	});
});

describe('passkeyRoutes(): options', () => {
	it('mounts no step-up route when auth has no stepUp: 404', async () => {
		const context = setup();
		const { passkeyRoutes } = await import('./routes');
		const { Hono } = await import('hono');
		const { cookie } = await withTotp(context);
		const bare = {
			...context.auth,
			stepUp: undefined,
		} as unknown as Parameters<typeof passkeyRoutes>[0];
		const app = new Hono().route('/p', passkeyRoutes(bare));
		for (const path of ['/p/step-up', '/p/step-up/confirm']) {
			const response = await app.request(path, json({}, cookie));
			expect(response.status).toBe(404);
		}
	});

	it('takes a type: a session of the type is admitted', async () => {
		const context = setup({ routes: { type: 'user' } });
		const { cookie } = await withTotp(context);
		const response = await context.routes.request('/auth/passkeys', {
			headers: { cookie },
		});
		expect(response.status).toBe(200);
	});

	it('takes a session middleware, and re-reads the session from the request', async () => {
		const seen: string[] = [];
		const context = setup({
			routes: {
				session: async (c, next) => {
					seen.push(c.req.path);
					await next();
				},
			},
		});
		const { cookie } = await withTotp(context);
		const list = await context.routes.request('/auth/passkeys', {
			headers: { cookie },
		});
		expect(list.status).toBe(200);
		expect(seen).toEqual(['/auth/passkeys']);
		// the middleware let it through, but there is no session in the request
		const anonymous = await context.routes.request('/auth/passkeys');
		expect(anonymous.status).toBe(401);
	});
});
