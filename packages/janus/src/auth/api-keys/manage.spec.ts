import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { createMemoryApiKeys } from '../port/memory';
import { DAY, setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';

describe('apiKeys.list', () => {
	it("lists a user's keys oldest first, in pages, without hash or token", async () => {
		const context = setup({ maxActive: 5 });
		const { current, user } = await signedIn(context);
		const { auth } = context;
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.create(current, { name, lifetime });
		}

		const first = await auth.apiKeys.list(user, { limit: 2 });
		const second = await auth.apiKeys.list(user, {
			limit: 2,
			after: first.nextCursor,
		});

		expect(first.items.map((key) => key.name)).toEqual(['a', 'b']);
		expect(second.items.map((key) => key.name)).toEqual(['c']);
		expect(second.nextCursor).toBeNull();
		expect(Object.keys(first.items[0] ?? {}).sort()).toEqual([
			'bound',
			'createdAt',
			'details',
			'expiresAt',
			'expiryNotifiedAt',
			'hint',
			'id',
			'lastUsedAt',
			'name',
			'replacedBy',
			'revokedAt',
			'scopes',
			'userId',
		]);
	});

	it('answers an empty page for a user without keys or an id that is none', async () => {
		const context = setup();
		const { user } = await signedIn(context);

		expect(await context.auth.apiKeys.list(user)).toEqual({
			items: [],
			nextCursor: null,
		});
		expect(await context.auth.apiKeys.list('nobody')).toEqual({
			items: [],
			nextCursor: null,
		});
	});

	it('refuses a cursor that is no key id, and a limit below 1', async () => {
		const context = setup();
		const { user } = await signedIn(context);

		expect(
			await rejection(context.auth.apiKeys.list(user, { after: 'x' })),
		).toMatchObject({ code: 'INVALID_CURSOR' });
		expect(
			await rejection(context.auth.apiKeys.list(user, { limit: 0 })),
		).toBeInstanceOf(TypeError);
	});
});

describe('apiKeys.revoke', () => {
	it('revokes a key of its owner, keeping the first revokedAt on a repeat', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});

		await context.auth.apiKeys.revoke(apiKey.id, { owner: user });
		const revokedAt = (await context.auth.apiKeys.list(user)).items[0]
			?.revokedAt;
		context.clock.advance(DAY);
		await context.auth.apiKeys.revoke(apiKey.id, { owner: user });

		expect(revokedAt).toEqual(new Date(Date.UTC(2026, 8, 23)));
		expect((await context.auth.apiKeys.list(user)).items[0]?.revokedAt).toEqual(
			revokedAt ?? null,
		);
	});

	it('answers NOT_FOUND for a key of another user, as for an unknown or malformed id', async () => {
		const context = setup();
		const { current } = await signedIn(context);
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

		const foreign = await rejection(
			auth.apiKeys.revoke(apiKey.id, { owner: grace.user }),
		);
		const unknown = await rejection(
			auth.apiKeys.revoke('0192b3a4-0000-7000-8000-000000000001', {
				owner: grace.user,
			}),
		);
		const malformed = await rejection(auth.apiKeys.revoke('nope'));

		for (const refusal of [foreign, unknown, malformed]) {
			expect(refusal).toMatchObject({ code: 'NOT_FOUND' });
		}
		expect((foreign as Error).message).toBe((unknown as Error).message);
		// Untouched: still standing.
		expect(
			(await auth.apiKeys.list(current.user)).items[0]?.revokedAt,
		).toBeNull();
	});

	it('refuses an owner that resolves to nothing, rather than revoking any key', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});
		// A request's missing user, passed along as `owner`.
		const nobody = undefined as unknown as typeof user;

		const refusal = await rejection(
			context.auth.apiKeys.revoke(apiKey.id, { owner: nobody }),
		);

		expect(refusal).toMatchObject({ code: 'NOT_FOUND' });
		expect(
			(await context.auth.apiKeys.list(user)).items[0]?.revokedAt,
		).toBeNull();
	});

	it("revokes any key without an owner: the administrator's path", async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});

		await context.auth.apiKeys.revoke(apiKey.id);

		expect(
			(await context.auth.apiKeys.list(user)).items[0]?.revokedAt,
		).not.toBeNull();
	});
});

describe('apiKeys.revokeAll', () => {
	it('revokes every standing key of the user, and only theirs, answering how many', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { auth } = context;
		await auth.apiKeys.create(current, { name: 'a', lifetime });
		await auth.apiKeys.create(current, { name: 'b', lifetime });
		const grace = await auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password: 'correct horse',
		});
		const proof = await auth.verifyEmail.send(grace.user);
		await auth.verifyEmail.confirm(proof.token);
		const graceCurrent = await auth.authenticate({
			authorization: `Bearer ${grace.token}`,
		});
		if (graceCurrent === null) throw new Error('expected a session');
		await auth.apiKeys.create(graceCurrent, { name: 'g', lifetime });

		expect(await auth.apiKeys.revokeAll(user)).toBe(2);
		expect(await auth.apiKeys.revokeAll(user)).toBe(0);
		expect(await auth.apiKeys.revokeAll('nobody')).toBe(0);
		expect(
			(await auth.apiKeys.list(grace.user)).items[0]?.revokedAt,
		).toBeNull();
	});
});

describe('deleting a user and collecting what lapsed', () => {
	it('deletes every key of a deleted user', async () => {
		const context = setup();
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});

		await context.auth.delete(user);

		expect(await context.keys.findApiKey(apiKey.id)).toBeNull();
	});

	it('collectExpired also deletes the lapsed keys', async () => {
		const context = setup();
		const { current } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});

		context.clock.advance(30 * DAY);
		const collected = await context.auth.collectExpired();

		expect(collected).toBeGreaterThanOrEqual(1);
		expect(await context.keys.findApiKey(apiKey.id)).toBeNull();
	});

	it('collectExpired with a key store that has no collector skips it', async () => {
		const memory = createMemoryApiKeys();
		const { deleteExpiredApiKeys: _omitted, ...withoutCollector } = memory;
		const context = setup({ keys: withoutCollector });
		await signedIn(context);

		context.clock.advance(30 * DAY);
		// The sessions store still has its collector.
		expect(await context.auth.collectExpired()).toBeGreaterThanOrEqual(0);
	});
});
