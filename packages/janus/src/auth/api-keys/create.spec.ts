import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { StepUpRequiredError } from '../../errors/janus-error';
import { DAY, MINUTE, setup, signedIn } from './api-keys.fixtures';
import { parseApiKeyToken } from './token';

describe('apiKeys.create', () => {
	it('answers the key and its token once, shaped prefix + id + secret', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);

		const { apiKey, token } = await context.auth.apiKeys.create(current, {
			name: '  CI  ',
			lifetime: '30d',
		});

		const parsed = parseApiKeyToken('sl_', token);
		expect(parsed?.id).toBe(apiKey.id);
		expect(apiKey).toMatchObject({
			userId: user.id,
			name: 'CI',
			lastUsedAt: null,
			revokedAt: null,
		});
		expect(apiKey.hint).toBe(
			`sl_${apiKey.id.replaceAll('-', '').slice(0, 6)}…`,
		);
		expect(apiKey.expiresAt.getTime() - apiKey.createdAt.getTime()).toBe(
			30 * DAY,
		);
		expect(JSON.stringify(apiKey)).not.toContain('secretHash');
	});

	it('stores the hash of the secret and never the secret', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { apiKey, token } = await context.auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '90d',
		});

		const stored = await context.keys.findApiKey(apiKey.id);
		const secret = parseApiKeyToken('sl_', token)?.secret ?? '';
		expect(stored?.secretHash).toMatch(/^[0-9a-f]{64}$/);
		expect(JSON.stringify(stored)).not.toContain(secret);
	});

	it('refuses a session that proved who it is freshWithin ago, with STEP_UP_REQUIRED', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);

		context.clock.advance(10 * MINUTE - 1);
		await context.auth.apiKeys.create(current, { name: 'a', lifetime: '30d' });
		context.clock.advance(1);
		const refusal = await rejection(
			context.auth.apiKeys.create(current, { name: 'b', lifetime: '30d' }),
		);

		expect(refusal).toBeInstanceOf(StepUpRequiredError);
		expect(refusal).toMatchObject({
			code: 'STEP_UP_REQUIRED',
			userId: user.id,
		});
		expect((await context.auth.apiKeys.list(user)).items).toHaveLength(1);
	});

	it('refuses a key principal with STEP_UP_REQUIRED and reason apiKey', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const principal = {
			via: 'apiKey' as const,
			user: current.user,
			apiKey: (
				await context.auth.apiKeys.create(current, {
					name: 'a',
					lifetime: '30d',
				})
			).apiKey,
			session: null,
			token: 'sl_x',
			renewed: false as const,
			scopes: null,
			bound: null,
		};

		const refusal = await rejection(
			context.auth.apiKeys.create(principal, { name: 'b', lifetime: '30d' }),
		);

		expect(refusal).toMatchObject({
			code: 'STEP_UP_REQUIRED',
			reason: 'apiKey',
			userId: user.id,
		});
		expect((await context.auth.apiKeys.list(user)).items).toHaveLength(1);
	});

	it('refuses an inactive user, and a user who is gone', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);

		await context.auth.setActive(user, false);
		expect(
			await rejection(
				context.auth.apiKeys.create(current, { name: 'a', lifetime: '30d' }),
			),
		).toMatchObject({ code: 'USER_INACTIVE' });

		await context.auth.delete(user);
		expect(
			await rejection(
				context.auth.apiKeys.create(current, { name: 'a', lifetime: '30d' }),
			),
		).toMatchObject({ code: 'NOT_FOUND' });
	});

	it.each([
		['', 'name'],
		['   ', 'name'],
		['x'.repeat(101), 'name'],
		[42 as never, 'name'],
	])(
		'refuses the name %p with API_KEY_INVALID on name',
		async (name, field) => {
			const context = setup();
			const { current, user } = await signedIn(context);

			const refusal = await rejection(
				context.auth.apiKeys.create(current, { name, lifetime: '30d' }),
			);

			expect(refusal).toMatchObject({ code: 'API_KEY_INVALID', field });
			expect((await context.auth.apiKeys.list(user)).items).toEqual([]);
		},
	);

	it('refuses a name no store can keep with API_KEY_INVALID on name', async () => {
		const context = setup();
		const { current } = await signedIn(context);

		for (const name of ['a\u0000b', 'lone \ud800 surrogate']) {
			expect(
				await rejection(
					context.auth.apiKeys.create(current, { name, lifetime: '30d' }),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'name' });
		}
	});

	it('refuses a user whose e-mail is not verified with EMAIL_UNVERIFIED, writing nothing', async () => {
		const context = setup();
		const { current, user } = await signedIn(context, { verified: false });

		const refusal = await rejection(
			context.auth.apiKeys.create(current, { name: 'a', lifetime: '30d' }),
		);

		expect(refusal).toMatchObject({
			code: 'EMAIL_UNVERIFIED',
			userId: user.id,
		});
		expect((await context.auth.apiKeys.list(user)).items).toEqual([]);
	});

	it('accepts a name of 100 characters once trimmed', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: ` ${'x'.repeat(100)} `,
			lifetime: '30d',
		});
		expect(apiKey.name).toHaveLength(100);
	});

	it.each(['7d', '1d', 'forever', '', '0d', -1, null, {}])(
		'refuses the lifetime %p with API_KEY_INVALID on lifetime',
		async (lifetime) => {
			const context = setup();
			const { current } = await signedIn(context);

			const refusal = await rejection(
				context.auth.apiKeys.create(current, {
					name: 'a',
					lifetime: lifetime as never,
				}),
			);

			expect(refusal).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'lifetime',
			});
		},
	);

	it('takes a configured lifetime written in another unit', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime: '720h' as never,
		});
		expect(apiKey.expiresAt.getTime() - apiKey.createdAt.getTime()).toBe(
			30 * DAY,
		);
	});
});
