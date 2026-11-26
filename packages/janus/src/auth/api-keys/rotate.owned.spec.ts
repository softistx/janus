import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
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
});
