import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { type JanusError, StoreFailure } from '../../errors/janus-error';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import { DAY, setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const unknown = '0192b3a4-0000-7000-8000-000000000001';

/** A store that counts its reads of one key. */
function counting() {
	const real = createMemoryApiKeys();
	const counter = { finds: 0 };
	const keys: ApiKeyStore = {
		...real,
		findApiKey: async (id) => {
			counter.finds += 1;
			return real.findApiKey(id);
		},
	};
	return { keys, counter };
}

describe('apiKeys.get', () => {
	it('answers a key as list does, with its hint and without its hash', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { auth } = context;
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});

		const found = await auth.apiKeys.get(apiKey.id);

		expect(found).toEqual(apiKey);
		expect(found?.hint).toStartWith('sl_');
		expect(JSON.stringify(found)).not.toContain('secretHash');
		expect(found).toEqual((await auth.apiKeys.list(user)).items[0] ?? null);
	});

	it('answers null for an unknown, malformed or non-string id, without reading the store for the last two', async () => {
		const { keys, counter } = counting();
		const { auth } = setup({ keys });

		expect(await auth.apiKeys.get(unknown)).toBeNull();
		expect(counter.finds).toBe(1);
		for (const bad of ['nope', '', 3, null, undefined, {}]) {
			expect(await auth.apiKeys.get(bad as unknown as string)).toBeNull();
		}
		expect(counter.finds).toBe(1);
	});

	it('answers a revoked and a lapsed key as they are', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { auth, clock } = context;
		const revoked = await auth.apiKeys.create(current, { name: 'r', lifetime });
		const lapsing = await auth.apiKeys.create(current, { name: 'l', lifetime });
		await auth.apiKeys.revoke(revoked.apiKey.id);
		clock.advance(31 * DAY);

		expect(
			(await auth.apiKeys.get(revoked.apiKey.id))?.revokedAt,
		).not.toBeNull();
		expect((await auth.apiKeys.get(lapsing.apiKey.id))?.id).toBe(
			lapsing.apiKey.id,
		);
	});

	it('answers null for a key of another user when owner is given', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { auth } = context;
		const { apiKey } = await auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});
		const grace = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password: 'correct horse',
		});

		expect(await auth.apiKeys.get(apiKey.id, { owner: grace.user })).toBeNull();
		expect(await auth.apiKeys.get(apiKey.id, { owner: user })).toEqual(apiKey);
		expect(await auth.apiKeys.get(apiKey.id)).toEqual(apiKey);
	});

	it('rejects with STORE_FAILED when findApiKey fails, never null', async () => {
		const real = createMemoryApiKeys();
		const keys: ApiKeyStore = {
			...real,
			findApiKey: async () => {
				throw new Error('connect ECONNREFUSED');
			},
		};
		const { auth } = setup({ keys });

		const error = await rejection(auth.apiKeys.get(unknown));

		expect(error).toBeInstanceOf(StoreFailure);
		expect((error as JanusError).code).toBe('STORE_FAILED');
	});
});
