import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { StepUpRequiredError } from '../../errors/janus-error';
import { assertFresh } from '../sessions/fresh';
import { DAY, MINUTE, setup, signedIn, withKey } from './api-keys.fixtures';

describe('authenticate with apiKey: true', () => {
	it('answers the key principal: via apiKey, the key, no session, no renewal', async () => {
		const context = setup();
		const { user, apiKey, request } = await withKey(context);

		const principal = await context.auth.authenticate(request, {
			apiKey: true,
		});

		expect(principal?.via).toBe('apiKey');
		if (principal?.via !== 'apiKey') throw new Error('expected a key');
		expect(principal.user.id).toBe(user.id);
		expect(principal.apiKey.id).toBe(apiKey.id);
		expect(principal.session).toBeNull();
		expect(principal.renewed).toBe(false);
		expect(JSON.stringify(principal.apiKey)).not.toContain('secretHash');
	});

	for (const [route, headers] of [
		[
			'the session cookie',
			(token: string, name: string) => ({ cookie: `${name}=${token}` }),
		],
		[
			'X-Session-Token',
			(token: string, _name: string) => ({ 'x-session-token': token }),
		],
	] as const) {
		it(`answers anonymous for a key in ${route}, with apiKey: true too`, async () => {
			const context = setup();
			const { token } = await withKey(context);

			expect(
				await context.auth.authenticate(
					headers(token, context.auth.cookie.name),
					{
						apiKey: true,
					},
				),
			).toBeNull();
			expect(
				await context.auth.authenticate(
					headers(token, context.auth.cookie.name),
				),
			).toBeNull();
		});

		it(`still answers a session token in ${route}`, async () => {
			const context = setup();
			await signedIn(context);
			const signed = await context.auth.signIn({
				email: 'ada@example.test',
				password: 'correct horse',
			});

			const principal = await context.auth.authenticate(
				headers(signed.token, context.auth.cookie.name),
				{ apiKey: true },
			);
			expect(principal?.via).toBe('session');
		});
	}

	it('still answers a session as via session', async () => {
		const context = setup();
		await signedIn(context);
		const signed = await context.auth.signIn({
			email: 'ada@example.test',
			password: 'correct horse',
		});

		const principal = await context.auth.authenticate(
			{ authorization: `Bearer ${signed.token}` },
			{ apiKey: true },
		);
		expect(principal?.via).toBe('session');
	});

	it('answers a token that only starts with the prefix by the session path, which knows no such token', async () => {
		const context = setup();
		await signedIn(context);

		expect(
			await context.auth.authenticate(
				{ authorization: 'Bearer sl_not-a-key-token' },
				{ apiKey: true },
			),
		).toBeNull();
	});

	it('refuses a wrong secret, an unknown id and a malformed token as anonymous', async () => {
		const context = setup();
		const { token } = await withKey(context);
		const wrong = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
		const unknown = `sl_${'0'.repeat(12)}7${'0'.repeat(3)}8${'0'.repeat(15)}_${token.slice(-43)}`;

		for (const bad of [wrong, unknown, 'sl_short']) {
			expect(
				await context.auth.authenticate(
					{ authorization: `Bearer ${bad}` },
					{ apiKey: true },
				),
			).toBeNull();
		}
	});

	it('answers anonymous for a revoked key', async () => {
		const context = setup();
		const { apiKey, request } = await withKey(context);
		await context.auth.apiKeys.revoke(apiKey.id);

		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).toBeNull();
	});

	it('answers anonymous once the key has lapsed, at its expiry exactly', async () => {
		const context = setup();
		const { request } = await withKey(context);

		context.clock.advance(30 * DAY - 1);
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).not.toBeNull();
		context.clock.advance(1);
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).toBeNull();
	});

	it('answers anonymous for an inactive or deleted user', async () => {
		const context = setup();
		const { user, request } = await withKey(context);
		await context.auth.setActive(user, false);
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).toBeNull();

		await context.auth.setActive(user, true);
		expect(
			await context.auth.authenticate(request, { apiKey: true }),
		).not.toBeNull();
	});

	it('answers anonymous for a user of another type than asked for', async () => {
		const context = setup();
		const { request } = await withKey(context);

		expect(
			await context.auth.authenticate(request, { apiKey: true, type: 'user' }),
		).not.toBeNull();
		expect(
			await context.auth.authenticate(request, {
				apiKey: true,
				type: 'other' as 'user',
			}),
		).toBeNull();
	});

	it('does not read the cookie or X-Session-Token when a bearer key is present: the first credential wins', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { token } = await context.auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});

		const principal = await context.auth.authenticate(
			{
				authorization: `Bearer ${token}`,
				'x-session-token': current.token,
			},
			{ apiKey: true },
		);
		expect(principal?.via).toBe('apiKey');
	});

	it('throws a TypeError when apiKeys is not configured', async () => {
		const { setup: plain } = await import('../../../test/auth');
		const { auth } = plain();
		const error = await rejection(
			(auth.authenticate as (r: unknown, o: unknown) => Promise<unknown>)(
				{},
				{ apiKey: true },
			),
		);
		expect(error).toBeInstanceOf(TypeError);
	});
});

describe('authenticate without apiKey: true', () => {
	it('answers null for a key-shaped bearer, valid or not', async () => {
		const context = setup();
		const { request } = await withKey(context);

		expect(await context.auth.authenticate(request)).toBeNull();
		expect(
			await context.auth.authenticate(request, { type: 'user' }),
		).toBeNull();
	});

	it('does not touch the key', async () => {
		const context = setup();
		const { apiKey, request } = await withKey(context);
		await context.auth.authenticate(request);

		expect((await context.keys.findApiKey(apiKey.id))?.lastUsedAt).toBeNull();
	});
});

describe('assertFresh with a principal', () => {
	it('refuses a key with STEP_UP_REQUIRED and reason apiKey, however recent', async () => {
		const context = setup();
		const { user, request } = await withKey(context);
		const principal = await context.auth.authenticate(request, {
			apiKey: true,
		});
		if (principal === null) throw new Error('expected a key');

		let refusal: unknown;
		try {
			assertFresh(principal, '10m', context.clock);
		} catch (error) {
			refusal = error;
		}
		expect(refusal).toBeInstanceOf(StepUpRequiredError);
		expect(refusal).toMatchObject({ reason: 'apiKey', userId: user.id });
	});

	it('applies the age rule to a session principal', async () => {
		const context = setup();
		const { current } = await signedIn(context);

		expect(() => assertFresh(current, '10m', context.clock)).not.toThrow();
		context.clock.advance(10 * MINUTE);
		expect(() => assertFresh(current, '10m', context.clock)).toThrow(
			StepUpRequiredError,
		);
	});
});
