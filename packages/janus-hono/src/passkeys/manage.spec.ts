import { describe, expect, it } from 'bun:test';
import {
	at,
	json,
	MINUTE,
	registerThrough,
	setup,
	withTotp,
} from '../../test/passkeys';

describe('passkeyRoutes(): registering and managing', () => {
	it('registers a passkey, lists it, renames it and removes it', async () => {
		const context = setup();
		const { routes } = context;
		const { cookie } = await withTotp(context);

		const options = await routes.request(
			'/auth/passkeys/registration-options',
			json({}, cookie),
		);
		expect(options.status).toBe(200);
		// the challenge is single-use: no cache keeps it
		expect(options.headers.get('cache-control')).toBe('no-store');
		const issued = (await options.json()) as {
			options: { challenge: string };
			challenge: string;
			expiresAt: string;
		};
		expect(issued.options.challenge).toBe(issued.challenge);
		expect(Date.parse(issued.expiresAt)).toBeGreaterThan(0);

		const registered = await routes.request(
			'/auth/passkeys',
			json(
				{
					challenge: issued.challenge,
					response: { challenge: issued.challenge, credentialId: 'cred-1' },
					name: 'Laptop',
				},
				cookie,
			),
		);
		expect(registered.status).toBe(201);
		const passkey = (await registered.json()) as Record<string, unknown>;
		expect(passkey).toMatchObject({ credentialId: 'cred-1', name: 'Laptop' });
		// the public key and the counter never leave the store
		expect(Object.keys(passkey)).not.toContain('publicKey');
		expect(Object.keys(passkey)).not.toContain('counter');

		const listed = await routes.request('/auth/passkeys', at(cookie));
		expect(listed.status).toBe(200);
		const { passkeys } = (await listed.json()) as {
			passkeys: { credentialId: string; name: string }[];
		};
		expect(passkeys.map((one) => one.credentialId)).toEqual(['cred-1']);

		const renamed = await routes.request(
			'/auth/passkeys/cred-1/rename',
			json({ name: 'Work laptop' }, cookie),
		);
		expect(renamed.status).toBe(204);
		const after = await routes.request('/auth/passkeys', at(cookie));
		expect(
			((await after.json()) as { passkeys: { name: string }[] }).passkeys[0]
				?.name,
		).toBe('Work laptop');

		const removed = await routes.request(
			'/auth/passkeys/cred-1',
			at(cookie, 'DELETE'),
		);
		expect(removed.status).toBe(204);
		const empty = await routes.request('/auth/passkeys', at(cookie));
		expect(await empty.json()).toEqual({ passkeys: [] });
	});

	it('answers 401 with no body to an anonymous request, on every route behind a session', async () => {
		const { routes } = setup();
		const requests = [
			routes.request('/auth/passkeys'),
			routes.request('/auth/passkeys/registration-options', json({})),
			routes.request('/auth/passkeys', json({})),
			routes.request('/auth/passkeys/cred-1/rename', json({ name: 'x' })),
			routes.request('/auth/passkeys/cred-1', { method: 'DELETE' }),
			routes.request('/auth/passkeys/step-up', json({})),
			routes.request('/auth/passkeys/step-up/confirm', json({})),
		];
		for (const response of await Promise.all(requests)) {
			expect(response.status).toBe(401);
			expect(await response.text()).toBe('');
		}
	});

	it('answers 404 for a passkey that is not there, to rename and to remove', async () => {
		const context = setup();
		const { cookie } = await withTotp(context);
		const { routes } = context;
		const renamed = await routes.request(
			'/auth/passkeys/nope/rename',
			json({ name: 'x' }, cookie),
		);
		expect(renamed.status).toBe(404);
		const removed = await routes.request(
			'/auth/passkeys/nope',
			at(cookie, 'DELETE'),
		);
		expect(removed.status).toBe(404);
	});

	it('refuses a user without an active second factor: 409 SECOND_FACTOR_NOT_ENROLLED', async () => {
		const { auth, routes } = setup();
		const created = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password: 'correct horse',
		});
		await auth.verifyEmail.confirm(
			(await auth.verifyEmail.send(created.user)).token,
		);
		const signed = await auth.signIn({
			email: 'grace@example.test',
			password: 'correct horse',
		});
		if (signed.status === 'secondFactor') throw new Error('unexpected');
		const response = await routes.request(
			'/auth/passkeys/registration-options',
			json({}, `${auth.cookie.name}=${signed.token}`),
		);
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			code: 'SECOND_FACTOR_NOT_ENROLLED',
		});
	});

	it('answers 400 PASSKEY_INVALID with field name for a bad name, and spends nothing', async () => {
		const context = setup();
		const { routes } = context;
		const { cookie } = await withTotp(context);
		const options = await routes.request(
			'/auth/passkeys/registration-options',
			json({}, cookie),
		);
		const { challenge } = (await options.json()) as { challenge: string };
		const body = { challenge, response: { challenge, credentialId: 'c1' } };

		const bad = await routes.request(
			'/auth/passkeys',
			json({ ...body, name: '   ' }, cookie),
		);
		expect(bad.status).toBe(400);
		expect(await bad.json()).toEqual({
			code: 'PASSKEY_INVALID',
			field: 'name',
		});

		// the challenge is still good
		const good = await routes.request(
			'/auth/passkeys',
			json({ ...body, name: 'Laptop' }, cookie),
		);
		expect(good.status).toBe(201);
	});

	it('answers 400 PASSKEY_INVALID, with no reason, for a response that does not verify', async () => {
		const context = setup();
		const { routes } = context;
		const { cookie } = await withTotp(context);
		const options = await routes.request(
			'/auth/passkeys/registration-options',
			json({}, cookie),
		);
		const { challenge } = (await options.json()) as { challenge: string };
		const response = await routes.request(
			'/auth/passkeys',
			json(
				{
					challenge,
					response: { challenge: 'other', credentialId: 'c1' },
					name: 'Laptop',
				},
				cookie,
			),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ code: 'PASSKEY_INVALID' });
	});

	it('answers 409 PASSKEY_TAKEN for a credential registered twice', async () => {
		const context = setup();
		const { cookie } = await withTotp(context);
		expect((await registerThrough(context, cookie)).status).toBe(201);
		context.clock.advance(1_000);
		const again = await registerThrough(context, cookie, 'cred-1', 'Twin');
		expect(again.status).toBe(409);
		expect(await again.json()).toEqual({ code: 'PASSKEY_TAKEN' });
	});

	it('answers a malformed body with the core code of the first missing field, never a 500', async () => {
		const context = setup();
		const { routes } = context;
		const { cookie } = await withTotp(context);
		for (const body of ['not json', '[]', 'null', '"text"']) {
			const response = await routes.request('/auth/passkeys', {
				method: 'POST',
				headers: { cookie, 'content-type': 'application/json' },
				body,
			});
			// the core checks the name before the challenge
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({
				code: 'PASSKEY_INVALID',
				field: 'name',
			});
		}
		const named = await routes.request(
			'/auth/passkeys',
			json({ name: 'x' }, cookie),
		);
		expect(named.status).toBe(400);
		expect(await named.json()).toEqual({ code: 'TOKEN_UNKNOWN' });
	});

	it('answers 403 STEP_UP_REQUIRED for a session older than freshWithin, to register and to remove', async () => {
		const context = setup();
		const { cookie } = await withTotp(context);
		expect((await registerThrough(context, cookie)).status).toBe(201);
		context.clock.advance(11 * MINUTE);

		const stale = await registerThrough(context, cookie, 'cred-2');
		// the options need no freshness; the registration does
		expect(stale.status).toBe(403);
		expect(await stale.json()).toEqual({ code: 'STEP_UP_REQUIRED' });

		const removed = await context.routes.request(
			'/auth/passkeys/cred-1',
			at(cookie, 'DELETE'),
		);
		expect(removed.status).toBe(403);
		expect(await removed.json()).toEqual({ code: 'STEP_UP_REQUIRED' });
	});
});
