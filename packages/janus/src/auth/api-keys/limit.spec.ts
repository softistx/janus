import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	DAY,
	setup,
	setupService,
	type setup as setupType,
	signedIn,
} from './api-keys.fixtures';

describe('apiKeys.create: maxActive', () => {
	it('refuses the key past the limit with API_KEY_LIMIT and maxActive, writing nothing', async () => {
		const context = setup({ maxActive: 2 });
		const { current, user } = await signedIn(context);
		const { auth } = context;
		await auth.apiKeys.create(current, { name: 'a', lifetime: '30d' });
		await auth.apiKeys.create(current, { name: 'b', lifetime: '30d' });

		const refusal = await rejection(
			auth.apiKeys.create(current, { name: 'c', lifetime: '30d' }),
		);

		expect(refusal).toMatchObject({
			code: 'API_KEY_LIMIT',
			maxActive: 2,
			userId: user.id,
		});
		const { items } = await auth.apiKeys.list(user);
		expect(items.map((key) => [key.name, key.revokedAt !== null])).toEqual([
			['a', false],
			['b', false],
		]);
	});

	it('counts neither a revoked nor a lapsed key', async () => {
		const context = setup({ maxActive: 2 });
		const { current, user } = await signedIn(context);
		const { auth, clock } = context;
		const first = await auth.apiKeys.create(current, {
			name: 'a',
			lifetime: '30d',
		});
		await auth.apiKeys.create(current, { name: 'b', lifetime: '30d' });
		await auth.apiKeys.revoke(first.apiKey.id, { owner: user });

		await auth.apiKeys.create(current, { name: 'c', lifetime: '30d' });
		expect(
			await rejection(
				auth.apiKeys.create(current, { name: 'd', lifetime: '30d' }),
			),
		).toMatchObject({ code: 'API_KEY_LIMIT' });

		// 30 days later "b" and "c" have lapsed; the session is stale too, so a
		// new one is signed in to be fresh.
		clock.advance(30 * DAY);
		const again = await auth.signIn({
			email: 'ada@example.test',
			password: 'correct horse',
		});
		const fresh = await auth.authenticate({
			authorization: `Bearer ${again.token}`,
		});
		if (fresh === null) throw new Error('expected a session');
		await auth.apiKeys.create(fresh, { name: 'e', lifetime: '30d' });
	});

	it('never exceeds the limit when creations race at it', async () => {
		const context = setup({ maxActive: 3 });
		const { current, user } = await signedIn(context);
		const { auth } = context;
		await auth.apiKeys.create(current, { name: 'a', lifetime: '30d' });
		await auth.apiKeys.create(current, { name: 'b', lifetime: '30d' });

		const results = await Promise.allSettled(
			[1, 2, 3, 4].map((n) =>
				auth.apiKeys.create(current, { name: `race ${n}`, lifetime: '30d' }),
			),
		);

		const { items } = await auth.apiKeys.list(user);
		const standing = items.filter((key) => key.revokedAt === null);
		expect(standing.length).toBeLessThanOrEqual(3);
		const created = results.filter((r) => r.status === 'fulfilled');
		expect(created.length).toBe(standing.length - 2);
		for (const result of results) {
			if (result.status === 'rejected') {
				expect(result.reason).toMatchObject({ code: 'API_KEY_LIMIT' });
			}
		}
	});

	it("does not count another user's keys", async () => {
		const context = setup({ maxActive: 1 });
		const { current } = await signedIn(context);
		const { auth } = context;
		await auth.apiKeys.create(current, { name: 'a', lifetime: '30d' });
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

		await auth.apiKeys.create(graceCurrent, { name: 'g', lifetime: '30d' });
	});
});

describe('apiKeys.createService: maxActive and a rotation', () => {
	it('does not count a key a rotation replaced, so the overlap holds no slot', async () => {
		const context = setupService({ maxActive: 2 });
		const { current } = await signedIn(
			context as unknown as ReturnType<typeof setupType>,
		);
		const { auth } = context;
		const owner = { type: 'account', id: 'a1' };
		const make = () =>
			auth.apiKeys.createService(current, {
				name: 'k',
				owner,
				scopes: ['mail:send'],
				lifetime: 'never',
			});
		const first = await make();
		await make();
		expect(await rejection(make())).toMatchObject({ code: 'API_KEY_LIMIT' });

		await auth.apiKeys.rotateOwned(current, owner, first.apiKey.id, {
			grace: '1d',
		});
		// Two standing keys again (the other and the rotated one): still full.
		expect(await rejection(make())).toMatchObject({ code: 'API_KEY_LIMIT' });
		const standing = (await auth.apiKeys.listOwned(owner)).items.filter(
			(key) => key.replacedBy === null && key.revokedAt === null,
		);
		expect(standing).toHaveLength(2);
	});
});
