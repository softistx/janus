import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const w1 = { type: 'workspace', id: 'w1' };
const w2 = { type: 'workspace', id: 'w2' };

describe('apiKeys.listBound', () => {
	it('lists the keys bound to one object, oldest first, in pages, whatever their state', async () => {
		const context = setup({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth } = context;
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.create(current, { name, lifetime, bound: w1 });
		}
		const other = await auth.apiKeys.create(current, {
			name: 'other',
			lifetime,
			bound: w2,
		});
		await auth.apiKeys.create(current, { name: 'unbound', lifetime });
		const first = await auth.apiKeys.listBound(w1, { limit: 2 });
		await auth.apiKeys.revoke(first.items[1]?.id ?? '');

		const again = await auth.apiKeys.listBound(w1, { limit: 2 });
		const second = await auth.apiKeys.listBound(w1, {
			limit: 2,
			after: again.nextCursor,
		});

		expect(again.items.map((key) => key.name)).toEqual(['a', 'b']);
		expect(again.items[1]?.revokedAt).not.toBeNull();
		expect(second.items.map((key) => key.name)).toEqual(['c']);
		expect(second.nextCursor).toBeNull();
		expect(
			(await auth.apiKeys.listBound(w2)).items.map((key) => key.id),
		).toEqual([other.apiKey.id]);
		expect(JSON.stringify(again)).not.toContain('secretHash');
	});

	it('answers an empty page for an object without keys or one that is no bound shape', async () => {
		const { auth } = setup();

		for (const object of [
			{ type: 'workspace', id: 'none' },
			{ type: '', id: 'w1' },
			null,
		]) {
			expect(await auth.apiKeys.listBound(object as typeof w1)).toEqual({
				items: [],
				nextCursor: null,
			});
		}
	});

	it('refuses a cursor that is no key id', async () => {
		const { auth } = setup();

		expect(
			await rejection(auth.apiKeys.listBound(w1, { after: 'x' })),
		).toMatchObject({ code: 'INVALID_CURSOR' });
	});
});

describe('apiKeys.revokeAllBound', () => {
	it("revokes the user's standing keys for one object and leaves the rest standing", async () => {
		const context = setup({ maxActive: 10 });
		const { current, user } = await signedIn(context);
		const { auth } = context;
		const bound = [
			await auth.apiKeys.create(current, { name: 'a', lifetime, bound: w1 }),
			await auth.apiKeys.create(current, { name: 'b', lifetime, bound: w1 }),
		];
		const elsewhere = await auth.apiKeys.create(current, {
			name: 'c',
			lifetime,
			bound: w2,
		});
		const unbound = await auth.apiKeys.create(current, {
			name: 'd',
			lifetime,
		});

		expect(await auth.apiKeys.revokeAllBound(user, w1)).toBe(2);
		expect(await auth.apiKeys.revokeAllBound(user, w1)).toBe(0);
		for (const { token } of bound) {
			expect(
				await auth.authenticate(
					{ authorization: `Bearer ${token}` },
					{ apiKey: true },
				),
			).toBeNull();
		}
		for (const { token } of [elsewhere, unbound]) {
			expect(
				await auth.authenticate(
					{ authorization: `Bearer ${token}` },
					{ apiKey: true },
				),
			).toMatchObject({ via: 'apiKey' });
		}
	});

	it('answers 0 for a user id that is none or an object that is no bound shape', async () => {
		const { auth } = setup();

		expect(await auth.apiKeys.revokeAllBound('nobody', w1)).toBe(0);
		expect(
			await auth.apiKeys.revokeAllBound(
				'0192f000-0000-7000-8000-000000000000',
				{ type: 'workspace' } as typeof w1,
			),
		).toBe(0);
	});

	it('is a TypeError, as listBound is, on a store without the bound capability', async () => {
		const {
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			updateApiKey: _u2,
			listUserBoundApiKeys: _u,
			...keys
		} = createMemoryApiKeys();
		const { auth } = setup({ keys });

		for (const call of [
			auth.apiKeys.listBound(w1),
			auth.apiKeys.revokeAllBound('nobody', w1),
		]) {
			const error = await rejection(call);
			expect(error).toBeInstanceOf(TypeError);
			expect(String(error)).toContain('does not implement listBoundApiKeys');
		}
	});
});
