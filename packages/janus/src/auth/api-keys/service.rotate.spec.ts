import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { mintId } from '../../ids/id';
import { createMemoryApiKeys } from '../port/memory';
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

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function withKey(
	options: Parameters<typeof setupService>[0] = {},
	lifetime: '30d' | 'never' = '30d',
) {
	const context = setupService(options);
	const { current } = await signedIn(context);
	const made = await context.auth.apiKeys.createService(current, {
		name: 'Mailer',
		owner,
		scopes,
		lifetime,
		details: { domains: ['example.org'] },
	});
	return { context, current, old: made };
}

const check = (context: ReturnType<typeof setupService>, token: string) =>
	context.auth.authenticate(bearer(token), { apiKey: true, service: true });

describe('apiKeys.rotateOwned', () => {
	it('keeps the old key until now + grace, then refuses it, the new one standing', async () => {
		const { context, current, old } = await withKey();
		const rotated = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{ grace: '1h' },
		);

		expect(rotated.replaced).toMatchObject({
			id: old.apiKey.id,
			replacedBy: rotated.apiKey.id,
			expiresAt: new Date(context.clock.now().getTime() + HOUR),
		});
		expect(rotated.apiKey.replacedBy).toBeNull();

		context.clock.advance(HOUR - MINUTE);
		expect(await check(context, old.token)).not.toBeNull();
		expect(await check(context, rotated.token)).not.toBeNull();
		context.clock.advance(MINUTE);
		expect(await check(context, old.token)).toBeNull();
		expect(await check(context, rotated.token)).not.toBeNull();
	});

	it("gives the new key the old key's name, scopes, details, owner and length", async () => {
		const { context, current, old } = await withKey();
		const rotated = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{ grace: '1h' },
		);
		expect(rotated.apiKey).toMatchObject({
			name: 'Mailer',
			scopes,
			bound: owner,
			details: { domains: ['example.org'] },
			userId: null,
			expiresAt: new Date(context.clock.now().getTime() + 30 * DAY),
		});
		expect(rotated.apiKey.id).not.toBe(old.apiKey.id);
		expect(rotated.token).not.toBe(old.token);
	});

	it('keeps a never-expiring key never-expiring, and takes a chosen lifetime', async () => {
		const { context, current, old } = await withKey({}, 'never');
		const same = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{ grace: '1h' },
		);
		expect(same.apiKey.expiresAt).toBeNull();
		expect(same.replaced.expiresAt).toEqual(
			new Date(context.clock.now().getTime() + HOUR),
		);
		const chosen = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			same.apiKey.id,
			{ grace: '1h', lifetime: '90d' },
		);
		expect(chosen.apiKey.expiresAt).toEqual(
			new Date(context.clock.now().getTime() + 90 * DAY),
		);
	});

	it('never extends an old key that lapses before the grace ends', async () => {
		const { context, current, old } = await withKey({ maxGrace: '60d' });
		const rotated = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{ grace: '45d' },
		);
		expect(rotated.replaced.expiresAt).toEqual(old.apiKey.expiresAt);
	});

	it('rotates at maxActive, the overlap counting for nothing', async () => {
		const { context, current, old } = await withKey({ maxActive: 2 });
		const { auth } = context;
		await auth.apiKeys.createService(current, {
			name: 'b',
			owner,
			scopes,
			lifetime: 'never',
		});
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{
				grace: '1h',
			},
		);
		// Old (replaced) is out of the count: the owner still holds 2, so no room.
		expect(
			await rejection(
				auth.apiKeys.createService(current, {
					name: 'c',
					owner,
					scopes,
					lifetime: 'never',
				}),
			),
		).toMatchObject({ code: 'API_KEY_LIMIT' });
		await auth.apiKeys.revokeOwned(owner, rotated.apiKey.id);
		await auth.apiKeys.createService(current, {
			name: 'c',
			owner,
			scopes,
			lifetime: 'never',
		});
	});

	it('is NOT_FOUND the second time: the key is replaced', async () => {
		const { context, current, old } = await withKey();
		await context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
			grace: '1h',
		});
		expect(
			await rejection(
				context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
					grace: '1h',
				}),
			),
		).toMatchObject({ code: 'NOT_FOUND' });
		expect((await context.auth.apiKeys.listOwned(owner)).items).toHaveLength(2);
	});

	it('revokes the new key and keeps the old one when the update is lost to a race', async () => {
		const base = createMemoryApiKeys();
		const keys = { ...base, updateApiKey: async () => null };
		const { context, current, old } = await withKey({ keys });
		const lost = await rejection(
			context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
				grace: '1h',
			}),
		);
		expect(lost).toMatchObject({ code: 'NOT_FOUND' });
		const { items } = await context.auth.apiKeys.listOwned(owner);
		expect(items.map((key) => key.revokedAt !== null)).toEqual([false, true]);
		expect(await check(context, old.token)).not.toBeNull();
	});

	it('revokes the new key when a racing creation leaves no room', async () => {
		const base = createMemoryApiKeys();
		let racing = false;
		const keys = {
			...base,
			insertApiKey: async (record: Parameters<typeof base.insertApiKey>[0]) => {
				await base.insertApiKey(record);
				if (racing) {
					await base.insertApiKey({ ...record, id: mintId(), name: 'racer' });
				}
			},
		};
		const { context, current, old } = await withKey({ keys, maxActive: 2 });
		await context.auth.apiKeys.createService(current, {
			name: 'b',
			owner,
			scopes,
			lifetime: 'never',
		});
		racing = true;
		const refused = await rejection(
			context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
				grace: '1h',
			}),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_LIMIT', maxActive: 2 });
		const stored = await context.auth.apiKeys.listOwned(owner);
		const oldRow = stored.items.find((key) => key.id === old.apiKey.id);
		expect(oldRow).toMatchObject({ replacedBy: null, revokedAt: null });
		// The new key is the one made by the rotation, revoked again.
		expect(
			stored.items.filter((key) => key.name === 'Mailer' && key.revokedAt),
		).toHaveLength(1);
	});

	it('revokes the new key and rethrows a store failure on the update', async () => {
		const base = createMemoryApiKeys();
		const keys = {
			...base,
			updateApiKey: async () => {
				throw new Error('down');
			},
		};
		const { context, current, old } = await withKey({ keys });
		const failure = await rejection(
			context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
				grace: '1h',
			}),
		);
		expect(failure).toMatchObject({ code: 'STORE_FAILED' });
		const { items } = await context.auth.apiKeys.listOwned(owner);
		expect(items.map((key) => key.revokedAt !== null)).toEqual([false, true]);
	});

	it('revokes the old key at once with a grace of 0', async () => {
		const { context, current, old } = await withKey();
		const rotated = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			old.apiKey.id,
			{ grace: 0 },
		);
		expect(rotated.replaced.revokedAt).toEqual(context.clock.now());
		expect(rotated.replaced.replacedBy).toBe(rotated.apiKey.id);
		expect(await check(context, old.token)).toBeNull();
		expect(await check(context, rotated.token)).not.toBeNull();
		const zero = await context.auth.apiKeys.rotateOwned(
			current,
			owner,
			rotated.apiKey.id,
			{ grace: '0s' },
		);
		expect(zero.replaced.revokedAt).not.toBeNull();
	});

	it('lets revokeOwned end an overlap at once', async () => {
		const { context, current, old } = await withKey();
		await context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
			grace: '1d',
		});
		expect(await check(context, old.token)).not.toBeNull();
		await context.auth.apiKeys.revokeOwned(owner, old.apiKey.id);
		expect(await check(context, old.token)).toBeNull();
	});

	it('refuses a grace over maxGrace, and a bad one, with API_KEY_INVALID', async () => {
		const { context, current, old } = await withKey({ maxGrace: '1d' });
		const rotate = (grace: unknown) =>
			rejection(
				context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
					grace: grace as string,
				}),
			);
		for (const grace of ['25h', '2d', 'soon', -1, undefined]) {
			expect(await rotate(grace)).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'grace',
			});
		}
		expect((await context.auth.apiKeys.listOwned(owner)).items).toHaveLength(1);
		await context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
			grace: '1d',
		});
	});

	it('defaults maxGrace to 7 days', async () => {
		const { context, current, old } = await withKey();
		expect(
			await rejection(
				context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
					grace: '8d',
				}),
			),
		).toMatchObject({ code: 'API_KEY_INVALID' });
		await context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
			grace: '7d',
		});
	});

	it("asks for authorize on the old key's scopes, and for a fresh proof", async () => {
		const asked: (readonly string[])[] = [];
		let allowed = true;
		const { context, current, old } = await withKey({
			authorize: (request) => {
				asked.push(request.scopes);
				return allowed;
			},
		});
		asked.length = 0;
		allowed = false;
		expect(
			await rejection(
				context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
					grace: '1h',
				}),
			),
		).toMatchObject({ code: 'API_KEY_REFUSED' });
		expect(asked).toEqual([scopes]);
		expect((await context.auth.apiKeys.listOwned(owner)).items).toHaveLength(1);

		context.clock.advance(HOUR);
		expect(
			await rejection(
				context.auth.apiKeys.rotateOwned(current, owner, old.apiKey.id, {
					grace: '1h',
				}),
			),
		).toMatchObject({ code: 'STEP_UP_REQUIRED' });
	});

	it('throws a TypeError, before any write, for a store without update', async () => {
		const { updateApiKey: _u, ...store } = createMemoryApiKeys();
		const bare = setupService({ keys: store });
		const { current } = await signedIn(bare);
		expect(
			await rejection(
				bare.auth.apiKeys.rotateOwned(current, owner, 'x'.repeat(26), {
					grace: '1h',
				}),
			),
		).toBeInstanceOf(TypeError);
	});
});
