import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const other = { type: 'account', id: 'a2' };
const scopes = ['mail:send'];

const wired = setupService;
const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

describe('apiKeys.listOwned and revokeOwned', () => {
	it('list the service keys of the owner only, oldest first, in pages', async () => {
		const context = wired({ maxActive: 10 });
		const { current } = await signedIn(context);
		const { auth } = context;
		for (const name of ['a', 'b', 'c']) {
			await auth.apiKeys.createService(current, {
				name,
				owner,
				scopes,
				lifetime: 'never',
			});
		}
		await auth.apiKeys.createService(current, {
			name: 'elsewhere',
			owner: other,
			scopes,
			lifetime: 'never',
		});
		await auth.apiKeys.create(current, {
			name: 'user',
			lifetime: '30d',
			bound: owner,
		});

		const first = await auth.apiKeys.listOwned(owner, { limit: 2 });
		const second = await auth.apiKeys.listOwned(owner, {
			limit: 2,
			after: first.nextCursor,
		});
		expect(first.items.map((key) => key.name)).toEqual(['a', 'b']);
		expect(second.items.map((key) => key.name)).toEqual(['c']);
		expect(second.nextCursor).toBeNull();
		expect(JSON.stringify(first)).not.toContain('secretHash');
		expect((await auth.apiKeys.listBound(owner)).items).toHaveLength(4);
	});

	it('revokes by id, idempotently, and not the key of another owner or a user key', async () => {
		const context = wired();
		const { current } = await signedIn(context);
		const { auth } = context;
		const mine = await auth.apiKeys.createService(current, {
			name: 'k',
			owner,
			scopes,
			lifetime: 'never',
		});
		const theirs = await auth.apiKeys.createService(current, {
			name: 'k',
			owner: other,
			scopes,
			lifetime: 'never',
		});
		const user = await auth.apiKeys.create(current, {
			name: 'u',
			lifetime: '30d',
			bound: owner,
		});

		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, theirs.apiKey.id)),
		).toMatchObject({ code: 'NOT_FOUND' });
		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, user.apiKey.id)),
		).toMatchObject({ code: 'NOT_FOUND' });
		expect(
			await rejection(auth.apiKeys.revokeOwned(owner, 'nope')),
		).toMatchObject({ code: 'NOT_FOUND' });

		await auth.apiKeys.revokeOwned(owner, mine.apiKey.id);
		await auth.apiKeys.revokeOwned(owner, mine.apiKey.id);
		const [row] = (await auth.apiKeys.listOwned(owner)).items;
		expect(row?.revokedAt).not.toBeNull();
		expect(
			(await context.keys.findApiKey(theirs.apiKey.id))?.revokedAt,
		).toBeNull();
	});
});
