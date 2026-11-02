import { describe, expect, it } from 'bun:test';
import { createMemoryApiKeys } from '../port/memory';
import { DAY, MINUTE, setup, withKey } from './api-keys.fixtures';

describe('authenticate: lastUsedAt', () => {
	it('writes it on first use, then at most once per lastUsedEvery (1h)', async () => {
		const context = setup();
		const { apiKey, request } = await withKey(context);
		const used = async () =>
			(await context.keys.findApiKey(apiKey.id))?.lastUsedAt?.getTime() ?? null;
		const start = context.clock.now().getTime();

		const first = await context.auth.authenticate(request, { apiKey: true });
		expect(first?.via === 'apiKey' && first.apiKey.lastUsedAt).toEqual(
			new Date(start),
		);
		expect(await used()).toBe(start);

		context.clock.advance(59 * MINUTE);
		await context.auth.authenticate(request, { apiKey: true });
		expect(await used()).toBe(start);

		// Stale means strictly older than lastUsedEvery.
		context.clock.advance(2 * MINUTE);
		await context.auth.authenticate(request, { apiKey: true });
		expect(await used()).toBe(start + 61 * MINUTE);
	});

	it('does not extend the key: expiresAt never moves', async () => {
		const context = setup();
		const { apiKey, request } = await withKey(context);
		context.clock.advance(2 * DAY);
		await context.auth.authenticate(request, { apiKey: true });

		expect((await context.keys.findApiKey(apiKey.id))?.expiresAt).toEqual(
			apiKey.expiresAt,
		);
	});
});

describe('authenticate: the write is asked for only when due', () => {
	it('does not call touchApiKey for a key used within lastUsedEvery', async () => {
		const real = createMemoryApiKeys();
		let touches = 0;
		const keys = {
			...real,
			touchApiKey: (...args: Parameters<typeof real.touchApiKey>) => {
				touches += 1;
				return real.touchApiKey(...args);
			},
		};
		const context = setup({ keys });
		const { request } = await withKey(context);

		await context.auth.authenticate(request, { apiKey: true });
		context.clock.advance(30 * MINUTE);
		await context.auth.authenticate(request, { apiKey: true });
		context.clock.advance(31 * MINUTE);
		await context.auth.authenticate(request, { apiKey: true });

		expect(touches).toBe(2);
	});
});
