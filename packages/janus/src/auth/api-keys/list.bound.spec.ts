import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { apiKey } from '../../conformance/api-keys/fixtures';
import { type JanusError, StoreFailure } from '../../errors/janus-error';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeyListOptions } from '../types';
import { setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const w1 = { type: 'workspace', id: 'w1' };
const w2 = { type: 'workspace', id: 'w2' };

/** Ada's keys: `a`, `b` bound to w1, `c` to w2, `d` unbound. */
async function seeded(options: { keys?: ApiKeyStore } = {}) {
	const context = setup({ maxActive: 10, ...options });
	const { current, user } = await signedIn(context);
	for (const [name, bound] of [
		['a', w1],
		['b', w1],
		['c', w2],
		['d', undefined],
	] as const) {
		await context.auth.apiKeys.create(current, {
			name,
			lifetime,
			...(bound === undefined ? {} : { bound }),
		});
	}
	return { ...context, user };
}

const names = (page: { items: readonly { name: string }[] }) =>
	page.items.map((key) => key.name);

describe('apiKeys.list with bound', () => {
	it('lists the keys bound to one object, none bound, or all when bound is absent', async () => {
		const { auth, user } = await seeded();

		expect(names(await auth.apiKeys.list(user, { bound: w1 }))).toEqual([
			'a',
			'b',
		]);
		expect(names(await auth.apiKeys.list(user, { bound: null }))).toEqual([
			'd',
		]);
		expect(names(await auth.apiKeys.list(user))).toEqual(['a', 'b', 'c', 'd']);
		expect(
			names(
				await auth.apiKeys.list(user, {
					bound: undefined,
				} as unknown as ApiKeyListOptions),
			),
		).toEqual(['a', 'b', 'c', 'd']);
	});

	it('answers an empty page for a value that is no bound shape', async () => {
		const { auth, user } = await seeded();

		for (const bound of [{ type: '', id: 'w1' }, { type: 'workspace' }, 3]) {
			expect(
				await auth.apiKeys.list(user, {
					bound: bound as unknown as { type: string; id: string },
				}),
			).toEqual({ items: [], nextCursor: null });
		}
	});

	it('answers an empty page for a user that is no id, without reading', async () => {
		const { auth, user } = await seeded();

		expect(
			await auth.apiKeys.list({ ...user, id: 'not-an-id' }, { bound: w1 }),
		).toEqual({ items: [], nextCursor: null });
	});

	it('pages a bound filter with a cursor', async () => {
		const { auth, user } = await seeded();

		const first = await auth.apiKeys.list(user, { bound: w1, limit: 1 });
		const second = await auth.apiKeys.list(user, {
			bound: w1,
			limit: 1,
			after: first.nextCursor,
		});

		expect(names(first)).toEqual(['a']);
		expect(names(second)).toEqual(['b']);
		expect(second.nextCursor).toBeNull();
	});

	it('refuses a bad cursor first, then a store without the bound capability, before any read', async () => {
		const real = createMemoryApiKeys();
		let reads = 0;
		const keys: ApiKeyStore = {
			insertApiKey: real.insertApiKey,
			findApiKey: real.findApiKey,
			listUserApiKeys: async (...args) => {
				reads += 1;
				return real.listUserApiKeys(...args);
			},
			touchApiKey: real.touchApiKey,
			revokeApiKey: real.revokeApiKey,
			revokeUserApiKeys: real.revokeUserApiKeys,
			deleteUserApiKeys: real.deleteUserApiKeys,
		};
		const context = setup({ keys });
		const { auth } = context;
		const { user } = await signedIn(context);

		const cursor = await rejection(
			auth.apiKeys.list(user, { bound: w1, after: 'nope' }),
		);
		const missing = await rejection(auth.apiKeys.list(user, { bound: w1 }));
		const missingNull = await rejection(
			auth.apiKeys.list(user, { bound: null }),
		);

		expect((cursor as JanusError).code).toBe('INVALID_CURSOR');
		expect(missing).toBeInstanceOf(TypeError);
		expect((missing as Error).message).toContain('apiKeys.list');
		expect(missingNull).toBeInstanceOf(TypeError);
		expect(reads).toBe(0);
		// Without a bound filter the store still serves list.
		expect(await auth.apiKeys.list(user)).toEqual({
			items: [],
			nextCursor: null,
		});
	});

	it('reads the store once with listUserBoundApiKeys', async () => {
		const real = createMemoryApiKeys();
		let calls = 0;
		const keys: ApiKeyStore = {
			...real,
			listUserBoundApiKeys: async (...args) => {
				calls += 1;
				return real.listUserBoundApiKeys(...args);
			},
		};
		const { auth, user } = await seeded({ keys });

		expect(names(await auth.apiKeys.list(user, { bound: w1 }))).toEqual([
			'a',
			'b',
		]);
		expect(calls).toBe(1);
	});

	describe('on a store without listUserBoundApiKeys', () => {
		const without = () => {
			const { listUserBoundApiKeys: _, ...rest } = createMemoryApiKeys();
			const reads: number[] = [];
			const keys: ApiKeyStore = {
				...rest,
				listUserApiKeys: async (userId, page) => {
					reads.push(page.first);
					return rest.listUserApiKeys(userId, page);
				},
			};
			return { keys, reads };
		};

		it('gives the same pages and cursors by reading the keys 100 at a time', async () => {
			const { keys, reads } = without();
			const { auth, user } = await seeded({ keys });

			expect(names(await auth.apiKeys.list(user, { bound: w1 }))).toEqual([
				'a',
				'b',
			]);
			expect(names(await auth.apiKeys.list(user, { bound: null }))).toEqual([
				'd',
			]);
			const first = await auth.apiKeys.list(user, { bound: w1, limit: 1 });
			const second = await auth.apiKeys.list(user, {
				bound: w1,
				limit: 1,
				after: first.nextCursor,
			});
			expect(names(first)).toEqual(['a']);
			expect(first.nextCursor).not.toBeNull();
			expect(names(second)).toEqual(['b']);
			expect(second.nextCursor).toBeNull();
			expect(new Set(reads)).toEqual(new Set([100]));
		});

		/** Seeds `bounds.length` keys of the user straight through the store, in id order. */
		async function seedThrough(
			keys: ApiKeyStore,
			userId: string,
			bounds: readonly (typeof w1 | undefined)[],
		) {
			for (const [index, bound] of bounds.entries()) {
				await keys.insertApiKey(
					apiKey({
						userId,
						name: `k${index}`,
						...(bound === undefined ? {} : { bound }),
					}),
				);
			}
		}

		it('keeps reading until the page fills across several reads', async () => {
			const { keys, reads } = without();
			const context = setup({ keys });
			const { user } = await signedIn(context);
			await seedThrough(
				keys,
				user.id,
				Array.from({ length: 150 }, (_, i) => (i < 148 ? w2 : w1)),
			);

			const page = await context.auth.apiKeys.list(user, {
				bound: w1,
				limit: 5,
			});

			expect(page.items).toHaveLength(2);
			expect(page.nextCursor).toBeNull();
			expect(reads).toEqual([100, 100]);
		});

		it('finds the key that proves another page follows in a later read', async () => {
			const { keys, reads } = without();
			const context = setup({ keys });
			const { user } = await signedIn(context);
			await seedThrough(
				keys,
				user.id,
				Array.from({ length: 101 }, (_, i) => (i === 0 || i === 100 ? w1 : w2)),
			);

			const page = await context.auth.apiKeys.list(user, {
				bound: w1,
				limit: 1,
			});

			expect(page.items).toHaveLength(1);
			expect(page.nextCursor).toBe(page.items[0]?.id ?? null);
			expect(page.nextCursor).not.toBeNull();
			expect(reads).toEqual([100, 100]);
		});

		it('rejects with STORE_FAILED when the scan read fails', async () => {
			const { listUserBoundApiKeys: _, ...rest } = createMemoryApiKeys();
			let failing = false;
			const keys: ApiKeyStore = {
				...rest,
				listUserApiKeys: async (...args) => {
					if (failing) throw new Error('connect ECONNREFUSED');
					return rest.listUserApiKeys(...args);
				},
			};
			const { auth, user } = await seeded({ keys });
			failing = true;

			const error = await rejection(auth.apiKeys.list(user, { bound: w1 }));

			expect(error).toBeInstanceOf(StoreFailure);
		});
	});

	it('rejects with STORE_FAILED when the store fails, never an empty page', async () => {
		const real = createMemoryApiKeys();
		const keys: ApiKeyStore = {
			...real,
			listUserBoundApiKeys: async () => {
				throw new Error('connect ECONNREFUSED');
			},
		};
		const { auth, user } = await seeded({ keys });

		const error = await rejection(auth.apiKeys.list(user, { bound: w1 }));

		expect(error).toBeInstanceOf(StoreFailure);
	});
});
