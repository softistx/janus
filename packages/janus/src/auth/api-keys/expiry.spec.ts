import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import { DAY, setup, setupService, signedIn } from './api-keys.fixtures';

describe('apiKeys.expiring', () => {
	it('never lists a key a rotation replaced', async () => {
		const context = setup({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth, clock, keys } = context;
		const replaced = await auth.apiKeys.create(current, {
			name: 'replaced',
			lifetime: '30d',
		});
		const kept = await auth.apiKeys.create(current, {
			name: 'kept',
			lifetime: '30d',
		});
		// A rotation marks a key replaced; only a service key is rotated by the
		// API, so the store is written to see the sweep's own filter.
		await keys.updateApiKey?.(replaced.apiKey.id, {
			replacedBy: kept.apiKey.id,
		});
		clock.advance(25 * DAY);

		const page = await auth.apiKeys.expiring({ within: '7d' });
		expect(page.items.map((key) => key.id)).toEqual([kept.apiKey.id]);
	});

	it('never lists a service key, even one that lapses within the duration', async () => {
		const context = setupService({ maxActive: 10 });
		const { current } = await signedIn(
			context as unknown as ReturnType<typeof setup>,
		);
		const { auth, clock } = context;
		const mine = await auth.apiKeys.create(current, {
			name: 'mine',
			lifetime: '30d',
		});
		await auth.apiKeys.createService(current, {
			name: 'service',
			owner: { type: 'account', id: 'a1' },
			scopes: ['mail:send'],
			lifetime: '30d',
		});
		clock.advance(25 * DAY);

		const page = await auth.apiKeys.expiring({ within: '7d' });
		expect(page.items.map((key) => key.id)).toEqual([mine.apiKey.id]);
	});

	it('lists the standing keys that lapse within the duration and are not notified, oldest first', async () => {
		const context = setup({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth, clock } = context;
		const soon = await auth.apiKeys.create(current, {
			name: 'soon',
			lifetime: '30d',
		});
		const revoked = await auth.apiKeys.create(current, {
			name: 'revoked',
			lifetime: '30d',
		});
		await auth.apiKeys.revoke(revoked.apiKey.id);
		const later = await auth.apiKeys.create(current, {
			name: 'later',
			lifetime: '90d',
		});
		// 25 days on: `soon` lapses in 5 days, `later` in 65.
		clock.advance(25 * DAY);

		const page = await auth.apiKeys.expiring({ within: '7d' });
		expect(page.items.map((key) => key.id)).toEqual([soon.apiKey.id]);
		expect(page.nextCursor).toBeNull();
		expect(
			(await auth.apiKeys.expiring({ within: 70 * DAY })).items.map(
				(key) => key.name,
			),
		).toEqual(['soon', 'later']);
		expect(later.apiKey.expiryNotifiedAt).toBeNull();

		// Lapsed: no notice for a key that no longer stands.
		clock.advance(6 * DAY);
		expect((await auth.apiKeys.expiring({ within: '7d' })).items).toEqual([]);
	});

	it('pages with limit and after', async () => {
		const context = setup({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth } = context;
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.create(current, { name, lifetime: '30d' });
		}

		const first = await auth.apiKeys.expiring({ within: '30d', limit: 2 });
		const second = await auth.apiKeys.expiring({
			within: '30d',
			limit: 2,
			after: first.nextCursor,
		});
		expect(first.items.map((key) => key.name)).toEqual(['a', 'b']);
		expect(second.items.map((key) => key.name)).toEqual(['c']);
		expect(
			await rejection(auth.apiKeys.expiring({ within: '7d', after: 'x' })),
		).toMatchObject({ code: 'INVALID_CURSOR' });
	});

	it('is a TypeError for a within that is no positive duration', async () => {
		const { auth } = setup();

		for (const within of [0, -1, 'soon', undefined]) {
			expect(
				await rejection(auth.apiKeys.expiring({ within: within as '7d' })),
			).toBeInstanceOf(TypeError);
		}
	});
});

describe('apiKeys.markExpiryNotified', () => {
	it('records the notice once and drops the key from the next sweep', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { auth, clock } = context;
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'CI',
			lifetime: '30d',
		});
		clock.advance(25 * DAY);

		expect(await auth.apiKeys.markExpiryNotified(apiKey.id)).toBe(true);
		const notifiedAt = clock.now();
		clock.advance(DAY);
		expect(await auth.apiKeys.markExpiryNotified(apiKey.id)).toBe(false);

		expect((await auth.apiKeys.expiring({ within: '7d' })).items).toEqual([]);
		const [listed] = (await auth.apiKeys.list(current.user)).items;
		expect(listed?.expiryNotifiedAt).toEqual(notifiedAt);
	});

	it('refuses no such key with NOT_FOUND', async () => {
		const { auth } = setup();

		for (const id of ['x', '0192f000-0000-7000-8000-000000000000']) {
			expect(
				await rejection(auth.apiKeys.markExpiryNotified(id)),
			).toMatchObject({ code: 'NOT_FOUND' });
		}
	});

	it('is a TypeError, as expiring is, on a store without the expiryNotice capability', async () => {
		const {
			listExpiringApiKeys: _l,
			markApiKeyExpiryNotified: _m,
			...keys
		} = createMemoryApiKeys();
		const { auth } = setup({ keys });

		for (const call of [
			auth.apiKeys.expiring({ within: '7d' }),
			auth.apiKeys.markExpiryNotified('0192f000-0000-7000-8000-000000000000'),
		]) {
			const error = await rejection(call);
			expect(error).toBeInstanceOf(TypeError);
			expect(String(error)).toContain('does not implement listExpiringApiKeys');
		}
	});
});
