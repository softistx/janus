import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const scopes = ['mail:send'];

const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

async function keyed(options: Parameters<typeof setupService>[0] = {}) {
	const context = setupService(options);
	const { current } = await signedIn(context);
	const made = await context.auth.apiKeys.createService(current, {
		name: 'k',
		owner,
		scopes,
		lifetime: '30d',
		details: { a: 1 },
	});
	return { ...context, current, made };
}

/** A new session after the clock moved: the first one is no longer fresh. */
async function again(context: Awaited<ReturnType<typeof keyed>>) {
	const signed = await context.auth.signIn({ email: ada.email, password });
	const current = await context.auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return current;
}

describe('apiKeys.updateOwned', () => {
	it('changes the name, the scopes and the details, and keeps the token', async () => {
		const { auth, current, made } = await keyed();
		const updated = await auth.apiKeys.updateOwned(
			current,
			owner,
			made.apiKey.id,
			{ name: 'renamed', scopes: ['mail:read'], details: { b: 2 } },
		);
		expect(updated).toMatchObject({
			id: made.apiKey.id,
			name: 'renamed',
			scopes: ['mail:read'],
			details: { b: 2 },
		});
		expect(JSON.stringify(updated)).not.toContain('secretHash');
		const principal = await auth.authenticate(
			{ authorization: `Bearer ${made.token}` },
			{ apiKey: true, service: true },
		);
		expect(principal).toMatchObject({ scopes: ['mail:read'] });
	});

	it('changes only the fields it is given', async () => {
		const { auth, current, made } = await keyed();
		const updated = await auth.apiKeys.updateOwned(
			current,
			owner,
			made.apiKey.id,
			{ name: 'only the name' },
		);
		expect(updated).toMatchObject({
			name: 'only the name',
			scopes,
			details: { a: 1 },
		});
	});

	it('answers an empty edit with the key, unwritten', async () => {
		const { auth, current, made } = await keyed();
		const same = await auth.apiKeys.updateOwned(
			current,
			owner,
			made.apiKey.id,
			{},
		);
		expect(same).toMatchObject({ id: made.apiKey.id, name: 'k', scopes });
	});

	it('checks the edits like createService', async () => {
		const { auth, current, made } = await keyed();
		const edit = (input: Record<string, unknown>) =>
			rejection(
				auth.apiKeys.updateOwned(
					current,
					owner,
					made.apiKey.id,
					input as never,
				),
			);
		expect(await edit({ name: '' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
		expect(await edit({ scopes: [] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await edit({ details: 'x' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'details',
		});
		const after = await auth.apiKeys.listOwned(owner);
		expect(after.items[0]).toMatchObject({ name: 'k', scopes });
	});

	it('asks the application to authorize the resulting scopes', async () => {
		let asked: readonly string[] = [];
		const { auth, current, made } = await keyed({
			authorize: (request) => {
				asked = request.scopes;
				return request.scopes.every((scope) => scope !== 'admin');
			},
		});
		const refused = await rejection(
			auth.apiKeys.updateOwned(current, owner, made.apiKey.id, {
				scopes: ['admin'],
			}),
		);
		expect(asked).toEqual(['admin']);
		expect(refused).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect((await auth.apiKeys.listOwned(owner)).items[0]?.scopes).toEqual(
			scopes,
		);
	});

	it('is not found for a key of another owner, a user key or an unknown id', async () => {
		const { auth, current, made } = await keyed();
		const user = await auth.apiKeys.create(current, {
			name: 'user',
			lifetime: '30d',
			bound: owner,
		});
		for (const [who, id] of [
			[{ type: 'account', id: 'a2' }, made.apiKey.id],
			[owner, user.apiKey.id],
			[owner, 'nope'],
		] as const) {
			expect(
				await rejection(
					auth.apiKeys.updateOwned(current, who, id, { name: 'x' }),
				),
			).toMatchObject({ code: 'NOT_FOUND' });
		}
	});

	it('refuses a revoked, lapsed or replaced key with API_KEY_NOT_STANDING', async () => {
		const { auth, clock, current, made } = await keyed({ maxActive: 5 });
		const revoked = await auth.apiKeys.createService(current, {
			name: 'r',
			owner,
			scopes,
			lifetime: '30d',
		});
		await auth.apiKeys.revokeOwned(owner, revoked.apiKey.id);
		const replaced = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1h' },
		);
		const lapsing = await auth.apiKeys.createService(current, {
			name: 'l',
			owner,
			scopes,
			lifetime: '30d',
		});
		clock.advance(31 * 86_400_000);
		const fresh = await again({ auth, clock, current, made } as never);
		for (const id of [
			revoked.apiKey.id,
			made.apiKey.id,
			lapsing.apiKey.id,
			replaced.apiKey.id,
		]) {
			expect(
				await rejection(
					auth.apiKeys.updateOwned(fresh, owner, id, { name: 'x' }),
				),
			).toMatchObject({ code: 'API_KEY_NOT_STANDING' });
		}
	});

	it('wants a fresh sign-in, like createService', async () => {
		const { auth, clock, current, made } = await keyed();
		clock.advance(60 * 60_000);
		expect(
			await rejection(
				auth.apiKeys.updateOwned(current, owner, made.apiKey.id, { name: 'x' }),
			),
		).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});
});
