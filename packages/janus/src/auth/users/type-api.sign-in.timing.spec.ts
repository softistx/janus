import { describe, expect, it } from 'bun:test';
import { ada, hasher, password, person } from '../../../test/auth';
import { mintId } from '../../ids/id';
import { fixedClock } from '../../time/clock';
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

	async function withUser(
		stub: PasswordHasher,
		options: {
			verifiers?: PasswordHasher[];
			hash?: () => Promise<string>;
		} = {},
	) {
		const store = createMemoryStores();
		const at = new Date(Date.UTC(2020, 0, 1));
		await store.users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: ada,
			logins: [ada.email],
			password: {
				hash: await (options.hash ?? (() => hasher.hash(password)))(),
				updatedAt: at,
			},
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
			...(options.verifiers === undefined
				? {}
				: { verifiers: options.verifiers }),
		});
	}

	const wrong = { email: ada.email, password: 'wrong password!' };

	it('pays a second verify when the stored hash needs a rehash', async () => {
		const { stub, calls } = counting(() => true);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		// The real verify, then the one-off measure of the current cost.
		expect(calls).toHaveLength(2);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		// Measured once: the next refusal only waits.
		expect(calls).toHaveLength(3);
	});

	it('trusts a same-prefix hash without needsRehash', async () => {
		const { stub, calls } = counting(undefined);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		expect(calls).toHaveLength(1);
	});

	it('pads a hash another hasher wrote', async () => {
		const legacyCalls: string[] = [];
		const legacy: PasswordHasher = {
			prefix: '$legacy$',
			hash: async (plain) => `$legacy$${plain}`,
			verify: async (plain, hash) => {
				legacyCalls.push(hash);
				return hash === `$legacy$${plain}`;
			},
		};
		const { stub, calls } = counting(() => false);
		const auth = await withUser(stub, {
			verifiers: [legacy],
			hash: () => legacy.hash(password),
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

	it('same-work-other-params hash refuses in about one verify, not two', async () => {
		const clock = fixedClock(0);
		// Deterministic costs on the injected clock: the current cost is 100 ms;
		// a hash with other parameters verifies in 90 ms.
		const costOf = (hash: string) => (hash.startsWith('$cur$old') ? 90 : 100);
		const current: PasswordHasher = {
			prefix: '$cur$',
			hash: async (plain) => `$cur$${plain}`,
			verify: async (plain, hash) => {
				clock.advance(costOf(hash));
				return hash.endsWith(plain) && hash.startsWith('$cur$');
			},
			needsRehash: (hash) => hash.startsWith('$cur$old'),
		};
		const store = createMemoryStores();
		const at = new Date(Date.UTC(2020, 0, 1));
		await store.users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: ada,
			logins: [ada.email],
			password: { hash: `$cur$old${password}`, updatedAt: at },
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
			hasher: current,
			clock,
		});
		const took = async (input: { email: string; password: string }) => {
			const start = clock.now().getTime();
			await expect(auth.signIn(input)).rejects.toThrow();
			return clock.now().getTime() - start;
		};
		// The first refusal also measures the current cost once.
		await took(wrong);
		const known = await took(wrong);
		const unknown = await took({
			email: 'nobody@example.test',
			password: 'x'.repeat(12),
		});
		expect(unknown).toBe(100);
		expect(known).toBe(100);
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
