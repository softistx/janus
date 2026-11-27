import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { DAY } from './api-keys.fixtures';
import {
	again,
	authenticate,
	HOUR,
	keyed,
	owner,
	scopes,
} from './rotate.fixtures';

describe('apiKeys.rotateOwned', () => {
	describe('checks', () => {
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

		it('refuses a lifetime that is not listed, and "never" only when configured', async () => {
			const context = await keyed({ never: false });
			const { auth, current, made } = context;
			expect(
				await rejection(
					auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
						lifetime: '7d',
					} as never),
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
});
