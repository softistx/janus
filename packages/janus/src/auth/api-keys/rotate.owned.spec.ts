import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	DAY,
	MINUTE,
	type setup,
	setupService,
	signedIn as signedInUser,
} from './api-keys.fixtures';

const owner = { type: 'account', id: 'a1' };
const scopes = ['mail:send'];
const HOUR = 60 * MINUTE;

const signedIn = (context: ReturnType<typeof setupService>) =>
	signedInUser(context as unknown as ReturnType<typeof setup>);

async function keyed(
	options: Parameters<typeof setupService>[0] = {},
	lifetime: '30d' | 'never' = '30d',
) {
	const context = setupService(options);
	const { current } = await signedIn(context);
	const made = await context.auth.apiKeys.createService(current, {
		name: 'k',
		owner,
		scopes,
		lifetime,
		details: { a: 1 },
	});
	return { ...context, current, made };
}

const authenticate = (
	context: Awaited<ReturnType<typeof keyed>>,
	token: string,
) =>
	context.auth.authenticate(
		{ authorization: `Bearer ${token}` },
		{ apiKey: true, service: true },
	);

/** A new session after the clock moved: the first one is no longer fresh. */
async function again(context: Awaited<ReturnType<typeof keyed>>) {
	const signed = await context.auth.signIn({ email: ada.email, password });
	const current = await context.auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	return current;
}

describe('apiKeys.rotateOwned', () => {
	it('with no grace revokes the old key at once and returns a working new token', async () => {
		const context = await keyed();
		const { auth, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '90d' },
		);
		expect(rotated.apiKey.id).not.toBe(made.apiKey.id);
		expect(rotated.apiKey).toMatchObject({
			name: 'k',
			scopes,
			details: { a: 1 },
			bound: owner,
			userId: null,
			replacedBy: null,
		});
		expect(rotated.previous).toMatchObject({
			id: made.apiKey.id,
			replacedBy: rotated.apiKey.id,
			revokedAt: expect.any(Date),
		});
		expect(JSON.stringify(rotated)).not.toContain('secretHash');
		expect(await authenticate(context, made.token)).toBeNull();
		expect(await authenticate(context, rotated.token)).toMatchObject({
			via: 'serviceKey',
			bound: owner,
		});
	});

	it('with a grace lets the old token live until it ends, then no more', async () => {
		const context = await keyed();
		const { auth, clock, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1h' },
		);
		expect(rotated.previous.revokedAt).toBeNull();
		expect(rotated.previous.replacedBy).toBe(rotated.apiKey.id);
		expect(rotated.previous.expiresAt?.getTime()).toBe(
			clock.now().getTime() + HOUR,
		);
		expect(rotated.previous.expiryNotifiedAt).toBeInstanceOf(Date);

		clock.advance(30 * MINUTE);
		expect(await authenticate(context, made.token)).not.toBeNull();
		expect(await authenticate(context, rotated.token)).not.toBeNull();
		clock.advance(31 * MINUTE);
		expect(await authenticate(context, made.token)).toBeNull();
		expect(await authenticate(context, rotated.token)).not.toBeNull();
	});

	it('never extends an old key that ends sooner than the grace', async () => {
		const context = await keyed();
		const { auth, clock, made } = context;
		clock.advance(30 * DAY - 10 * MINUTE);
		const rotated = await auth.apiKeys.rotateOwned(
			await again(context),
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1d' },
		);
		expect(rotated.previous.expiresAt?.getTime()).toBe(
			made.apiKey.expiresAt?.getTime() as number,
		);
	});

	it('accepts a grace in milliseconds and 0 as none, and refuses anything else', async () => {
		const context = await keyed({ maxActive: 10 });
		const { auth, current } = context;
		const rotate = (id: string, grace: unknown) =>
			auth.apiKeys.rotateOwned(current, owner, id, {
				lifetime: '30d',
				grace,
			} as never);
		const first = await rotate(context.made.apiKey.id, HOUR);
		const second = await rotate(first.apiKey.id, 0);
		expect(second.previous.revokedAt).toBeInstanceOf(Date);
		for (const bad of ['soon', -1, '0h', Number.NaN, {}]) {
			expect(await rejection(rotate(second.apiKey.id, bad))).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'grace',
			});
		}
	});

	it('takes overrides on the new key only and keeps the old key as it was', async () => {
		const context = await keyed();
		const { auth, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{
				lifetime: '30d',
				grace: '1h',
				name: 'new name',
				scopes: ['mail:read'],
				details: { b: 2 },
			},
		);
		expect(rotated.apiKey).toMatchObject({
			name: 'new name',
			scopes: ['mail:read'],
			details: { b: 2 },
		});
		expect(rotated.previous).toMatchObject({
			name: 'k',
			scopes,
			details: { a: 1 },
		});
		expect(await authenticate(context, made.token)).toMatchObject({ scopes });
		expect(await authenticate(context, rotated.token)).toMatchObject({
			scopes: ['mail:read'],
		});
	});

	it('checks the overrides and authorizes the resulting scopes in the one call, writing nothing on a refusal', async () => {
		const asked: (readonly string[])[] = [];
		const context = await keyed({
			authorize: (request) => {
				asked.push(request.scopes);
				return !request.scopes.includes('admin');
			},
		});
		const { auth, current, made } = context;
		const rotate = (input: Record<string, unknown>) =>
			rejection(
				auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
					lifetime: '30d',
					...input,
				} as never),
			);
		expect(await rotate({ name: '' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'name',
		});
		expect(await rotate({ scopes: [] })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'scopes',
		});
		expect(await rotate({ details: 'x' })).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'details',
		});
		expect(await rotate({ scopes: ['admin'] })).toMatchObject({
			code: 'API_KEY_REFUSED',
		});
		expect(asked.at(-1)).toEqual(['admin']);

		const listed = await auth.apiKeys.listOwned(owner);
		expect(listed.items.map((key) => key.id)).toEqual([made.apiKey.id]);
		expect(listed.items[0]).toMatchObject({
			revokedAt: null,
			replacedBy: null,
		});
		expect(await authenticate(context, made.token)).not.toBeNull();
	});

	it('requires a lifetime, and "never" only when configured', async () => {
		const context = await keyed({ never: false });
		const { auth, current, made } = context;
		expect(
			await rejection(
				auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {} as never),
			),
		).toMatchObject({ code: 'API_KEY_INVALID', field: 'lifetime' });
		expect(
			await rejection(
				auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
					lifetime: 'never',
				} as never),
			),
		).toMatchObject({ code: 'API_KEY_INVALID', field: 'lifetime' });
	});

	it('rotates a key that never expires into a dated one', async () => {
		const context = await keyed({}, 'never');
		const { auth, clock, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1d' },
		);
		expect(rotated.apiKey.expiresAt?.getTime()).toBe(
			clock.now().getTime() + 30 * DAY,
		);
		expect(rotated.previous.expiresAt?.getTime()).toBe(
			clock.now().getTime() + DAY,
		);
	});

	it('is not found for another owner, a user key or an unknown id', async () => {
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
					auth.apiKeys.rotateOwned(current, who, id, { lifetime: '30d' }),
				),
			).toMatchObject({ code: 'NOT_FOUND' });
		}
	});

	it('refuses an already replaced, revoked or lapsed key with API_KEY_NOT_STANDING', async () => {
		const context = await keyed({ maxActive: 5 });
		const { auth, clock, current, made } = context;
		let fresh = current;
		const rotate = (id: string) =>
			rejection(
				auth.apiKeys.rotateOwned(fresh, owner, id, { lifetime: '30d' }),
			);
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1h' },
		);
		expect(await rotate(made.apiKey.id)).toMatchObject({
			code: 'API_KEY_NOT_STANDING',
		});
		await auth.apiKeys.revokeOwned(owner, rotated.apiKey.id);
		expect(await rotate(rotated.apiKey.id)).toMatchObject({
			code: 'API_KEY_NOT_STANDING',
		});
		const lapsing = await auth.apiKeys.createService(current, {
			name: 'l',
			owner,
			scopes,
			lifetime: '30d',
		});
		clock.advance(31 * DAY);
		fresh = await again(context);
		expect(await rotate(lapsing.apiKey.id)).toMatchObject({
			code: 'API_KEY_NOT_STANDING',
		});
	});

	it('lets one of two concurrent rotations win and revokes the other new key', async () => {
		const context = await keyed({ maxActive: 5 });
		const { auth, current, made } = context;
		const results = await Promise.allSettled([
			auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
				lifetime: '30d',
				grace: '1h',
			}),
			auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
				lifetime: '30d',
				grace: '1h',
			}),
		]);
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
		const lost = results.find((r) => r.status === 'rejected');
		expect(lost).toMatchObject({
			reason: { code: 'API_KEY_NOT_STANDING' },
		});
		const standing = (await auth.apiKeys.listOwned(owner)).items.filter(
			(key) => key.revokedAt === null,
		);
		// The old key (in its grace) and the one new key.
		expect(standing).toHaveLength(2);
	});

	it('does not count the replaced key, nor the one being replaced, against maxActive', async () => {
		const context = await keyed({ maxActive: 1 });
		const { auth, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '30d', grace: '1h' },
		);
		// The old key still stands for an hour, yet the owner is at one active key.
		expect(
			await rejection(
				auth.apiKeys.createService(current, {
					name: 'extra',
					owner,
					scopes,
					lifetime: '30d',
				}),
			),
		).toMatchObject({ code: 'API_KEY_LIMIT' });
		// And rotating again is still possible: the replaced key is excluded.
		const again = await auth.apiKeys.rotateOwned(
			current,
			owner,
			rotated.apiKey.id,
			{ lifetime: '30d' },
		);
		expect(again.apiKey.id).not.toBe(rotated.apiKey.id);
	});

	it('leaves the old key untouched when the application refuses', async () => {
		let allow = true;
		const context = await keyed({ authorize: () => allow });
		const { auth, current, made } = context;
		allow = false;
		expect(
			await rejection(
				auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
					lifetime: '30d',
				}),
			),
		).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect(await authenticate(context, made.token)).not.toBeNull();
		expect((await auth.apiKeys.listOwned(owner)).items).toHaveLength(1);
	});

	it('wants a fresh proof', async () => {
		const { auth, clock, current, made } = await keyed();
		clock.advance(HOUR);
		expect(
			await rejection(
				auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
					lifetime: '30d',
				}),
			),
		).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});
});
