import { describe, expect, it } from 'bun:test';
import {
	ada,
	assertionOf,
	at,
	cookieHeader,
	jar,
	json,
	password,
	registerThrough,
	setup,
	withTotp,
} from '../../test/passkeys';
import { DEVICE_COOKIE } from '../device';

/** Ada with a TOTP and one passkey, then a fresh sign-in that stops at the second factor. */
async function challenged() {
	const context = setup();
	const { cookie } = await withTotp(context);
	await registerThrough(context, cookie);
	const result = await context.auth.signIn({ email: ada.email, password });
	if (result.status !== 'secondFactor') throw new Error('expected a challenge');
	return { ...context, result };
}

describe('passkeyRoutes(): POST /sign-in', () => {
	it('answers the second factor with the assertion, sets the session cookie and answers the id', async () => {
		const { auth, routes, result } = await challenged();
		expect(result.methods).toEqual(['totp', 'passkey']);

		const response = await routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'cred-1'),
			}),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		const cookies = jar(response);
		expect(cookies[auth.cookie.name]).toBeTruthy();
		const { id } = (await response.json()) as { id: string };
		expect(id).toBe(result.userId);

		// the cookie is a session
		const list = await routes.request(
			'/auth/passkeys',
			at(cookieHeader(cookies)),
		);
		expect(list.status).toBe(200);
	});

	it('spends the challenge: a second assertion on it is TOKEN_SPENT or TOKEN_UNKNOWN, 400', async () => {
		const { routes, result } = await challenged();
		const body = {
			challenge: result.challenge,
			assertion: assertionOf(result.passkeyOptions, 'cred-1'),
		};
		expect(
			(await routes.request('/auth/passkeys/sign-in', json(body))).status,
		).toBe(200);
		const again = await routes.request('/auth/passkeys/sign-in', json(body));
		expect(again.status).toBe(400);
	});

	it('counts a wrong assertion: 401 CODE_INVALID with attemptsLeft, and no cookie', async () => {
		const { routes, result } = await challenged();
		const response = await routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'someone-else'),
			}),
		);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			code: 'CODE_INVALID',
			attemptsLeft: 4,
		});
		expect(response.headers.getSetCookie()).toEqual([]);
	});

	it('answers 400 TOKEN_UNKNOWN for a missing, malformed or made-up challenge', async () => {
		const { routes } = await challenged();
		for (const body of [{}, { challenge: 7 }, { challenge: 'made-up' }]) {
			const response = await routes.request(
				'/auth/passkeys/sign-in',
				json({ ...body, assertion: {} }),
			);
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ code: 'TOKEN_UNKNOWN' });
		}
	});

	it('needs no session: it is the sign-in', async () => {
		const { routes, result } = await challenged();
		const response = await routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'cred-1'),
			}),
		);
		expect(response.status).not.toBe(401);
	});

	it('hands the answer to onSignedIn after the cookie is set', async () => {
		const context = setup({
			routes: {
				onSignedIn: (c, signedIn) => c.json({ token: signedIn.token }, 200),
			},
		});
		const { cookie } = await withTotp(context);
		await registerThrough(context, cookie);
		const result = await context.auth.signIn({ email: ada.email, password });
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const response = await context.routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'cred-1'),
			}),
		);
		const { token } = (await response.json()) as { token: string };
		expect(token).toBeTruthy();
		expect(jar(response)[context.auth.cookie.name]).toBe(token);
	});

	it('reads and sets the device cookie when given device options', async () => {
		const context = setup({ routes: { device: {} } });
		const { cookie } = await withTotp(context);
		await registerThrough(context, cookie);
		const result = await context.auth.signIn(
			{ email: ada.email, password },
			{ device: null },
		);
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const response = await context.routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'cred-1'),
			}),
		);
		expect(response.status).toBe(200);
		expect(jar(response)[DEVICE_COOKIE]).toBeTruthy();
	});
});
