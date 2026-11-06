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
