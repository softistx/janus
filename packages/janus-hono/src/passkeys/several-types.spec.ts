import { describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import {
	assertionOf,
	at,
	jar,
	json,
	password,
	setup,
	severalTypes,
} from '../../test/passkeys';
import { totpAt } from '../../test/totp';
import { bindJanus } from '../bind';
import { janusErrors } from '../errors';
import { passkeyRoutes } from './routes';

/** Grace (staff) with an active TOTP and a session, and the routes of the `staff` type. */
async function staffWithTotp() {
	const { auth, clock } = severalTypes();
	const routes = new Hono()
		.route('/auth/passkeys', passkeyRoutes(auth, { type: 'staff' }))
		.onError(janusErrors());
	const signed = await auth.staff.signUp({ username: 'grace', password });
	const { secret } = await auth.staff.secondFactor.enroll(signed.user);
	await auth.staff.secondFactor.activate(
		signed.user,
		totpAt(secret, clock.now().getTime()),
	);
	return { auth, routes, cookie: `${auth.cookie.name}=${signed.token}` };
}

async function register(
	routes: Hono,
	cookie: string,
	credentialId: string,
): Promise<Response> {
	const options = await routes.request(
		'/auth/passkeys/registration-options',
		json({}, cookie),
	);
	const { challenge } = (await options.json()) as { challenge: string };
	return routes.request(
		'/auth/passkeys',
		json(
			{
				challenge,
				response: { challenge, credentialId },
				name: 'Laptop',
			},
			cookie,
		),
	);
}

describe('passkeyRoutes(): several user types', () => {
	it('registers, lists and signs in through auth[type]', async () => {
		const { auth, routes, cookie } = await staffWithTotp();

		expect((await register(routes, cookie, 'cred-1')).status).toBe(201);
		const listed = await routes.request('/auth/passkeys', at(cookie));
		expect(listed.status).toBe(200);
		expect(
			((await listed.json()) as { passkeys: unknown[] }).passkeys,
		).toHaveLength(1);

		const result = await auth.staff.signIn({ username: 'grace', password });
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const response = await routes.request(
			'/auth/passkeys/sign-in',
			json({
				challenge: result.challenge,
				assertion: assertionOf(result.passkeyOptions, 'cred-1'),
			}),
		);
		expect(response.status).toBe(200);
		expect(jar(response)[auth.cookie.name]).toBeTruthy();
	});

	it('answers 401 to a session of another user type', async () => {
		const { auth, cookie } = await staffWithTotp();
		const patients = new Hono().route(
			'/auth/passkeys',
			passkeyRoutes(auth, { type: 'patient' }),
		);
		const response = await patients.request('/auth/passkeys', at(cookie));
		expect(response.status).toBe(401);
	});

	it('reads auth[type].stepUp for the step-up routes', async () => {
		const { auth, routes, cookie } = await staffWithTotp();
		// mounted: grace has no passkey to step up with
		expect(
			(await routes.request('/auth/passkeys/step-up', json({}, cookie))).status,
		).toBe(409);

		const patients = new Hono()
			.route('/auth/passkeys', passkeyRoutes(auth, { type: 'patient' }))
			.onError(janusErrors());
		const signed = await auth.patient.signUp({
			email: 'ada@example.test',
			name: 'Ada',
			password,
		});
		const response = await patients.request(
			'/auth/passkeys/step-up',
			json({}, `${auth.cookie.name}=${signed.token}`),
		);
		// mounted: the patient has no passkey to step up with
		expect(response.status).toBe(409);
	});

	it('refuses several types with no type, or an unknown one, with a TypeError', () => {
		const { auth } = severalTypes();
		expect(() => passkeyRoutes(auth as never)).toThrow(TypeError);
		expect(() => passkeyRoutes(auth as never, { type: 'nurse' })).toThrow(
			/auth\.nurse has no passkeys/,
		);
	});

	it('serves them through bindJanus(), and a single type too', async () => {
		const { auth, cookie } = await staffWithTotp();
		const bound = bindJanus({ auth }).passkeyRoutes({ type: 'staff' });
		const response = await new Hono()
			.route('/auth/passkeys', bound)
			.request('/auth/passkeys', at(cookie));
		expect(response.status).toBe(200);

		const single = setup();
		const alone = bindJanus({ auth: single.auth }).passkeyRoutes();
		expect((await new Hono().route('/p', alone).request('/p')).status).toBe(
			401,
		);
	});
});
