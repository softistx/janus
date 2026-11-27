import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { mintId } from '../../ids/id';
import { DAY } from './api-keys.fixtures';
import { again, keyed, owner, scopes } from './rotate.fixtures';

const exact = (clock: { now(): Date }, ms: number) =>
	new Date(clock.now().getTime() + ms + 123);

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

	it('keeps never for a never-expiring key when the configuration lists it', async () => {
		const context = await keyed({}, 'never');
		const { auth, current, made } = context;
		const rotated = await auth.apiKeys.rotateOwned(
			current,
			owner,
			made.apiKey.id,
			{},
		);
		expect(rotated.apiKey.expiresAt).toBeNull();
	});

	it('refuses neither for a never-expiring key when "never" is not listed', async () => {
		const context = await keyed({ never: false });
		const { auth, clock, current, keys } = context;
		const legacy = mintId();
		await keys.insertApiKey({
			id: legacy,
			userId: null,
			name: 'legacy',
			secretHash: 'h',
			createdAt: clock.now(),
			expiresAt: null,
			lastUsedAt: null,
			revokedAt: null,
			scopes,
			bound: owner,
		});
		const refused = await rejection(
			auth.apiKeys.rotateOwned(current, owner, legacy, {}),
		);
		expect(refused).toMatchObject({
			code: 'API_KEY_INVALID',
			field: 'lifetime',
		});
		expect((refused as Error).message).toContain(
			'give a lifetime or an expiresAt',
		);
	});

	it('still maps a lifetime from now', async () => {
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
	});

	it('refuses both together, and an instant that is past, NaN or no Date, before reading anything', async () => {
		const { auth, clock, current, made } = await keyed();
		const both = await rejection(
			auth.apiKeys.rotateOwned(current, owner, made.apiKey.id, {
				lifetime: '30d',
				expiresAt: exact(clock, DAY),
			} as never),
		);
		expect(both).toMatchObject({ code: 'API_KEY_INVALID', field: 'expiresAt' });
		for (const expiresAt of [
			new Date(clock.now().getTime() - 1),
			new Date(Number.NaN),
			'2030-01-01',
		]) {
			expect(
				await rejection(
					auth.apiKeys.rotateOwned(current, owner, 'unknown-id', {
						expiresAt,
					} as never),
				),
			).toMatchObject({ code: 'API_KEY_INVALID', field: 'expiresAt' });
		}
	});
});
