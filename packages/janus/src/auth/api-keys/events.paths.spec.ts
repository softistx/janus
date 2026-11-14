import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import type { UserEvent } from '../events';
import { createMemoryStores } from '../port/memory';
import { DAY, setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';
const w1 = { type: 'workspace', id: 'w1' };

/** Every event the spec hears, in order. */
function recording(options: Parameters<typeof setup>[0] = {}) {
	const heard: UserEvent[] = [];
	const context = setup({
		maxActive: 10,
		...options,
		events: (event) => {
			heard.push(event);
		},
	});
	return { context, heard };
}

const kinds = (heard: readonly UserEvent[]) => heard.map((e) => e.type);

/** A key written straight to the store, for a user `create` would refuse. */
async function squatterKey(context: ReturnType<typeof setup>, userId: string) {
	const now = context.clock.now();
	await context.keys.insertApiKey({
		id: mintId(),
		userId,
		name: 'squatted',
		secretHash: 'a'.repeat(64),
		createdAt: now,
		expiresAt: new Date(now.getTime() + 30 * DAY),
		lastUsedAt: null,
		revokedAt: null,
	});
}

/** Memory stores whose `findUser` counts its reads, then answers `answer`. */
function countingStores(answer: 'real' | 'null' | 'throw') {
	const stores = createMemoryStores();
	const reads = { count: 0 };
	const failure = new StoreFailure('findUser');
	const users = {
		...stores.users,
		async findUser(...args: Parameters<typeof stores.users.findUser>) {
			reads.count += 1;
			if (answer === 'throw') throw failure;
			if (answer === 'null') return null;
			return stores.users.findUser(...args);
		},
	};
	return { stores: { ...stores, users }, reads, failure };
}

describe('API key events, on the paths that revoke', () => {
	it('sends user.apiKeyRevoked once, before user.emailVerified, on the first proof of an e-mail', async () => {
		const { context, heard } = recording();
		const { user } = await signedIn(context, { verified: false });
		await squatterKey(context, user.id);
		await squatterKey(context, user.id);
		heard.length = 0;

		const link = await context.auth.verifyEmail.send(user);
		await context.auth.verifyEmail.confirm(link.token, { firstProof: true });

		const revoked = heard.filter((e) => e.type === 'user.apiKeyRevoked');
		expect(revoked).toHaveLength(1);
		expect(revoked[0]).toMatchObject({ userId: user.id, count: 2 });
		expect(kinds(heard).indexOf('user.apiKeyRevoked')).toBeLessThan(
			kinds(heard).indexOf('user.emailVerified'),
		);
	});

	it('sends user.apiKeyRevoked on a reset that verifies the e-mail, even with revokeOnPasswordReset: false', async () => {
		const { context, heard } = recording({ revokeOnPasswordReset: false });
		const { user } = await signedIn(context, { verified: false });
		await squatterKey(context, user.id);
		heard.length = 0;
		const link = await context.auth.resetPassword.request(ada.email);

		await context.auth.resetPassword.confirm(
			link?.token ?? '',
			'brand new one',
		);

		const revoked = heard.filter((e) => e.type === 'user.apiKeyRevoked');
		expect(revoked).toHaveLength(1);
		expect(revoked[0]).toMatchObject({ userId: user.id, count: 1 });
	});

	it('sends only user.deleted when the user is deleted with their keys', async () => {
		const { context, heard } = recording();
		const { current, user } = await signedIn(context);
		await context.auth.apiKeys.create(current, { name: 'a', lifetime });
		heard.length = 0;

		expect(await context.auth.delete(user)).toBe(true);

		expect(kinds(heard)).toEqual(['user.deleted']);
	});

	it('refuses a revoke by another owner, with no event', async () => {
		const { context, heard } = recording();
		const { current } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
		});
		heard.length = 0;

		await rejection(
			context.auth.apiKeys.revoke(apiKey.id, { owner: 'someone-else' }),
		);

		expect(heard).toEqual([]);
		expect((await context.keys.findApiKey(apiKey.id))?.revokedAt).toBeNull();
	});
});

describe('API key events, and the read of the user', () => {
	it('throws the store error and revokes nothing when findUser throws', async () => {
		const { stores, failure } = countingStores('throw');
		const real = createMemoryStores();
		// Created through an instance that reads normally, then revoked through
		// one whose users store fails.
		const writer = setup({ store: real, maxActive: 10 });
		const { current, user } = await signedIn(writer);
		const { apiKey } = await writer.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
			bound: w1,
		});
		const failing = setup({
			keys: writer.keys,
			store: { ...real, users: stores.users },
			events: () => undefined,
		});

		for (const call of [
			() => failing.auth.apiKeys.revoke(apiKey.id),
			() => failing.auth.apiKeys.revokeAll(user),
			() => failing.auth.apiKeys.revokeAllBound(user, w1),
		]) {
			expect(await rejection(call())).toBe(failure);
		}
		expect((await writer.keys.findApiKey(apiKey.id))?.revokedAt).toBeNull();
	});

	it('never reads the user when no listener is set', async () => {
		const { stores, reads } = countingStores('real');
		const context = setup({ store: stores, maxActive: 10 });
		const { current, user } = await signedIn(context);
		const { apiKey } = await context.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
			bound: w1,
		});
		reads.count = 0;

		await context.auth.apiKeys.revoke(apiKey.id);
		await context.auth.apiKeys.revokeAll(user);
		await context.auth.apiKeys.revokeAllBound(user, w1);

		expect(reads.count).toBe(0);
	});

	it('sends nothing when findUser answers null', async () => {
		const real = createMemoryStores();
		const writer = setup({ store: real, maxActive: 10 });
		const { current, user } = await signedIn(writer);
		const { apiKey } = await writer.auth.apiKeys.create(current, {
			name: 'a',
			lifetime,
			bound: w1,
		});
		const { stores } = countingStores('null');
		const heard: UserEvent[] = [];
		const gone = setup({
			keys: writer.keys,
			store: { ...real, users: stores.users },
			events: (event) => {
				heard.push(event);
			},
		});

		await gone.auth.apiKeys.revoke(apiKey.id);
		await gone.auth.apiKeys.revokeAll(user);
		await gone.auth.apiKeys.revokeAllBound(user, w1);

		expect(heard).toEqual([]);
		expect((await writer.keys.findApiKey(apiKey.id))?.revokedAt).not.toBeNull();
	});
});
