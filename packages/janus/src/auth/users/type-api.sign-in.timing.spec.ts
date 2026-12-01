import { describe, expect, it } from 'bun:test';
import { ada, hasher, password, person } from '../../../test/auth';
import { mintId } from '../../ids/id';
import type { PasswordHasher } from '../config';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

/**
 * Counts verifies instead of timing them: a failed sign-in must pay at least
 * one verify at the current cost, as an unknown login does.
 */
describe('sign-in timing: a wrong password against a cheaper hash', () => {
	function counting(needsRehash: ((hash: string) => boolean) | undefined) {
		const calls: string[] = [];
		const stub: PasswordHasher = {
			prefix: hasher.prefix,
			hash: (plain) => hasher.hash(plain),
			verify: async (plain, hash) => {
				calls.push(hash);
				return hasher.verify(plain, hash);
			},
			...(needsRehash === undefined ? {} : { needsRehash }),
		};
		return { stub, calls };
	}

	async function withUser(stub: PasswordHasher) {
		const store = createMemoryStores();
		const at = new Date(Date.UTC(2020, 0, 1));
		await store.users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: ada,
			logins: [ada.email],
			password: { hash: await hasher.hash(password), updatedAt: at },
			secondFactor: null,
			avatar: null,
			emailVerifiedAt: null,
			version: 0,
			createdAt: at,
			updatedAt: at,
		});
		return janus({
			user: person,
			password: { login: 'email' },
			store,
			hasher: stub,
		});
	}

	const wrong = { email: ada.email, password: 'wrong password!' };

	it('pays a second verify when the stored hash needs a rehash', async () => {
		const { stub, calls } = counting(() => true);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		expect(calls).toHaveLength(2);
	});

	it('trusts a same-prefix hash as current when the hasher has no needsRehash', async () => {
		const { stub, calls } = counting(undefined);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		expect(calls).toHaveLength(1);
	});

	it('pays a second verify for a hash another hasher wrote', async () => {
		const legacyCalls: string[] = [];
		const legacy = {
			prefix: '$legacy$',
			hash: async (plain: string) => `$legacy$${plain}`,
			verify: async (plain: string, hash: string) => {
				legacyCalls.push(hash);
				return hash === `$legacy$${plain}`;
			},
		};
		const { stub, calls } = counting(() => false);
		const store = createMemoryStores();
		const at = new Date(Date.UTC(2020, 0, 1));
		await store.users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: ada,
			logins: [ada.email],
			password: { hash: await legacy.hash(password), updatedAt: at },
			secondFactor: null,
			avatar: null,
			emailVerifiedAt: null,
			version: 0,
			createdAt: at,
			updatedAt: at,
		});
		const auth = janus({
			user: person,
			password: { login: 'email' },
			store,
			hasher: stub,
			verifiers: [legacy],
		});
		await expect(auth.signIn(wrong)).rejects.toThrow();
		// The legacy verifier compared once; the current hasher paid the dummy.
		expect(legacyCalls).toHaveLength(1);
		expect(calls).toHaveLength(1);
	});

	it('pays one verify when the stored hash is at the current cost', async () => {
		const { stub, calls } = counting(() => false);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		expect(calls).toHaveLength(1);
	});

	it('pays one verify for an unknown login, as the current-cost path does', async () => {
		const { stub, calls } = counting(() => false);
		const auth = await withUser(stub);
		await expect(
			auth.signIn({ email: 'nobody@example.test', password: 'x'.repeat(12) }),
		).rejects.toThrow();
		expect(calls).toHaveLength(1);
	});
});
