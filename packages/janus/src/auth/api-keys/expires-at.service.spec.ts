import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { DAY } from './api-keys.fixtures';
import { again, authenticate, keyed, owner, scopes } from './rotate.fixtures';

const exact = (clock: { now(): Date }, ms: number) =>
	new Date(clock.now().getTime() + ms + 123);

describe('apiKeys.createService with an exact expiry', () => {
	it('stores the given instant as the key expiry, to the millisecond', async () => {
		const context = await keyed();
		const { auth, clock, current, keys } = context;
		const expiresAt = exact(clock, 17 * DAY);
		const { apiKey, token } = await auth.apiKeys.createService(current, {
			name: 'dated',
			owner,
			scopes,
			expiresAt,
		});
		expect(apiKey.expiresAt?.getTime()).toBe(expiresAt.getTime());
		expect((await keys.findApiKey(apiKey.id))?.expiresAt?.getTime()).toBe(
			expiresAt.getTime(),
		);
		expect(await authenticate(context, token)).not.toBeNull();
		clock.advance(17 * DAY + 124);
		expect(await authenticate(context, token)).toBeNull();
	});

	it('refuses an instant that is not in the future, or no date', async () => {
		const { auth, clock, current } = await keyed();
		for (const expiresAt of [
			clock.now(),
			new Date(clock.now().getTime() - 1),
			new Date(Number.NaN),
			'2030-01-01' as never,
		]) {
			expect(
				await rejection(
					auth.apiKeys.createService(current, {
						name: 'bad',
						owner,
						scopes,
						expiresAt,
					}),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'expiresAt' });
		}
	});

	it('refuses a lifetime and an instant together, or neither', async () => {
		const { auth, clock, current } = await keyed();
		const both = await rejection(
			auth.apiKeys.createService(current, {
				name: 'both',
				owner,
				scopes,
				lifetime: '30d',
				expiresAt: exact(clock, DAY),
			} as never),
		);
		expect(both).toMatchObject({ code: 'API_KEY_INVALID', field: 'expiresAt' });
		const neither = await rejection(
			auth.apiKeys.createService(current, {
				name: 'neither',
				owner,
				scopes,
			} as never),
		);
		expect(neither).toMatchObject({ code: 'API_KEY_INVALID' });
	});
});

describe('apiKeys.rotateOwned with an exact expiry', () => {
	it('takes an instant instead of a lifetime', async () => {
		const context = await keyed();
		const { auth, clock, current, made } = context;
		const expiresAt = exact(clock, 5 * DAY);
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ expiresAt },
		);
		expect(rotated.apiKey.expiresAt?.getTime()).toBe(expiresAt.getTime());
	});

	it('keeps the old key exact expiry when neither is given', async () => {
		const context = await keyed();
		const { auth, clock, current } = context;
		const expiresAt = exact(clock, 9 * DAY);
		const dated = await auth.apiKeys.createService(current, {
			name: 'dated',
			owner,
			scopes,
			expiresAt,
		});
		const rotated = await auth.apiKeys.rotateOwned(
			await again(context),
			owner,
			dated.apiKey.id,
			{},
		);
		expect(rotated.apiKey.expiresAt?.getTime()).toBe(expiresAt.getTime());
	});

	it('still maps a lifetime from now, and refuses both together', async () => {
		const context = await keyed();
		const { auth, clock, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{ lifetime: '90d' },
		);
		expect(rotated.apiKey.expiresAt?.getTime()).toBe(
			clock.now().getTime() + 90 * DAY,
		);
		const refused = await rejection(
			auth.apiKeys.rotateOwned(current, owner, rotated.apiKey.id, {
				lifetime: '30d',
				expiresAt: exact(clock, DAY),
			} as never),
		);
		expect(refused).toMatchObject({ code: 'API_KEY_INVALID' });
	});
});
