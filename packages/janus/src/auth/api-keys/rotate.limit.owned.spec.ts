import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import type { Duration } from '../../time/duration';
import { DAY, MINUTE } from './api-keys.fixtures';
import {
	again,
	authenticate,
	HOUR,
	keyed,
	owner,
	scopes,
} from './rotate.fixtures';

describe('apiKeys.rotateOwned', () => {
	describe('limits', () => {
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

		it('counts a key in grace against maxActive, the key being rotated excepted, so a loop of rotations stops at the cap', async () => {
			const context = await keyed({ maxActive: 2 });
			const { auth, current, made } = context;
			const rotate = (id: string) =>
				auth.apiKeys.rotateOwned(current, owner, id, {
					lifetime: '30d',
					grace: '1h',
				});
			// One key at a cap of two: the old key (in grace) and the new one make two.
			const first = await rotate(made.apiKey.id);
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
			// A second rotation still fits: live tokens reach maxActive + 1.
			const second = await rotate(first.apiKey.id);
			// A third does not: the two keys in grace fill the cap.
			expect(await rejection(rotate(second.apiKey.id))).toMatchObject({
				code: 'API_KEY_LIMIT',
				maxActive: 2,
			});
			const live = (await auth.apiKeys.listOwned(owner)).items.filter(
				(key) => key.revokedAt === null,
			);
			expect(live).toHaveLength(3);
			// The tokens in grace lapse, and the owner can rotate again.
			context.clock.advance(HOUR + MINUTE);
			const fresh = await again(context);
			const third = await auth.apiKeys.rotateOwned(
				fresh,
				owner,
				second.apiKey.id,
				{ lifetime: '30d', grace: '1h' },
			);
			expect(third.apiKey.id).not.toBe(second.apiKey.id);
		});

		it('refuses a grace longer than service.maxGrace (7d by default) on the grace field', async () => {
			const context = await keyed({ maxActive: 5 });
			const { auth, current, made } = context;
			const rotate = (id: string, grace: Duration) =>
				auth.apiKeys.rotateOwned(current, owner, id, {
					lifetime: '30d',
					grace,
				});
			expect(await rejection(rotate(made.apiKey.id, '8d'))).toMatchObject({
				code: 'API_KEY_INVALID',
				field: 'grace',
			});
			expect(await authenticate(context, made.token)).not.toBeNull();
			expect((await auth.apiKeys.listOwned(owner)).items).toHaveLength(1);
			const rotated = await rotate(made.apiKey.id, '7d');
			expect(rotated.previous.expiresAt?.getTime()).toBe(
				context.clock.now().getTime() + 7 * DAY,
			);
		});

		it('takes the maxGrace of the configuration', async () => {
			const context = await keyed({ maxGrace: '1h', maxActive: 5 });
			const { auth, current, made } = context;
			expect(
				await rejection(
					auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
						lifetime: '30d',
						grace: '2h',
					}),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'grace' });
			const rotated = await auth.apiKeys.rotateOwned(
				current,
				owner,
				made.apiKey.id,
				{ lifetime: '30d', grace: '1h' },
			);
			expect(rotated.previous.revokedAt).toBeNull();
		});
	});
});
