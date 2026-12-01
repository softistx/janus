import { describe, expect, it } from 'bun:test';
import { ada, hasher, password, person } from '../../../test/auth';
import { mintId } from '../../ids/id';
import { fixedClock } from '../../time/clock';
import type { PasswordHasher } from '../config';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

/**
 * Counts verifies, then times them on a fixed clock: a refused sign-in costs
 * about one verify at the current cost, as an unknown login does, not two.
 */
describe('sign-in timing: a wrong password against a cheaper hash', () => {
	const counted = fixedClock(0);

	function counting(needsRehash: ((hash: string) => boolean) | undefined) {
		const calls: string[] = [];
		const stub: PasswordHasher = {
			prefix: hasher.prefix,
			hash: (plain) => hasher.hash(plain),
			verify: async (plain, hash) => {
				calls.push(hash);
				// Each verify takes 10 ms on the fixed clock, so a measure is
				// never a dropped zero.
				counted.advance(10);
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
			clock: counted,
			...(options.verifiers === undefined
				? {}
				: { verifiers: options.verifiers }),
		});
	}

	const wrong = { email: ada.email, password: 'wrong password!' };

	it('measures the current cost once when the stored hash needs a rehash', async () => {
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
		// The legacy verifier compared once; the current hasher timed its dummy.
		expect(legacyCalls).toHaveLength(1);
		expect(calls).toHaveLength(1);
	});

	it('pays one verify when the stored hash is at the current cost', async () => {
		const { stub, calls } = counting(() => false);
		const auth = await withUser(stub);
		await expect(auth.signIn(wrong)).rejects.toThrow();
		expect(calls).toHaveLength(1);
	});

	describe('on a fixed clock with deterministic costs', () => {
		// The current cost is 100 ms; the same hasher's hash with other
		// parameters verifies in 90 ms; a foreign (verifiers) hash in 20 ms.
		async function timed(
			options: {
				foreign?: boolean;
				inactive?: boolean;
				requireVerifiedEmail?: boolean;
				failMeasureOnce?: boolean;
				// Costs, in ms, of the next one-off measures and of the next
				// unknown-login verifies; 100 once the queue is empty.
				measureCosts?: number[];
				unknownCosts?: number[];
			} = {},
		) {
			const clock = fixedClock(0);
			const counts = { current: 0, dummy: 0, foreign: 0 };
			let failNext = options.failMeasureOnce === true;
			const measureCosts = [...(options.measureCosts ?? [])];
			const unknownCosts = [...(options.unknownCosts ?? [])];
			const current: PasswordHasher = {
				prefix: '$cur$',
				hash: async (plain) => `$cur$${plain}`,
				verify: async (plain, hash) => {
					counts.current += 1;
					if (plain.startsWith('janus-dummy-')) {
						counts.dummy += 1;
						if (failNext) {
							failNext = false;
							throw new Error('boom');
						}
					}
					const queued = plain.startsWith('janus-dummy-')
						? measureCosts.shift()
						: hash.startsWith('$cur$janus-dummy-')
							? unknownCosts.shift()
							: undefined;
					clock.advance(queued ?? (hash.startsWith('$cur$old') ? 90 : 100));
					return hash.endsWith(plain) && hash.startsWith('$cur$');
				},
				needsRehash: (hash) => hash.startsWith('$cur$old'),
			};
			const legacy: PasswordHasher = {
				prefix: '$legacy$',
				hash: async (plain) => `$legacy$${plain}`,
				verify: async (plain, hash) => {
					counts.foreign += 1;
					clock.advance(20);
					return hash === `$legacy$${plain}`;
				},
			};
			const store = createMemoryStores();
			const at = new Date(Date.UTC(2020, 0, 1));
			await store.users.insertUser({
				id: mintId(),
				type: 'user',
				schemaVersion: '1',
				active: options.inactive !== true,
				fields: ada,
				logins: [ada.email],
				password: {
					hash:
						options.foreign === true
							? `$legacy$${password}`
							: `$cur$old${password}`,
					updatedAt: at,
				},
				secondFactor: null,
				avatar: null,
				emailVerifiedAt: null,
				version: 0,
				createdAt: at,
				updatedAt: at,
			});
			const auth = janus({
				user: person,
				password: {
					login: 'email',
					...(options.requireVerifiedEmail === true
						? { requireVerifiedEmail: true }
						: {}),
				},
				store,
				hasher: current,
				...(options.foreign === true ? { verifiers: [legacy] } : {}),
				clock,
			});
			const took = async (input: { email: string; password: string }) => {
				const start = clock.now().getTime();
				await expect(auth.signIn(input)).rejects.toThrow();
				return clock.now().getTime() - start;
			};
			const unknown = {
				email: 'nobody@example.test',
				password: 'x'.repeat(12),
			};
			return { auth, clock, counts, took, unknown };
		}

		it('same-work-other-params hash refuses in about one verify, not two', async () => {
			const { counts, took, unknown } = await timed();
			// The first refusal has no estimate yet: the real verify (90) plus
			// one timed verify (100), under two full verifies.
			expect(await took(wrong)).toBeLessThanOrEqual(190);
			expect(counts.dummy).toBe(1);
			expect(await took(wrong)).toBe(100);
			expect(await took(unknown)).toBe(100);
		});

		const right = { email: ada.email, password };

		it('pads an inactive account refused after a matching password', async () => {
			const { took, unknown } = await timed({ inactive: true });
			await took(unknown);
			// The matching verify on the old hash takes 90, padded to 100.
			expect(await took(right)).toBe(100);
			expect(await took(wrong)).toBe(100);
		});

		it('pads an unverified e-mail refused after a matching password', async () => {
			const { took, unknown } = await timed({ requireVerifiedEmail: true });
			await took(unknown);
			expect(await took(right)).toBe(100);
		});

		it('pads a foreign-prefix hash refused after a matching password', async () => {
			const { took, unknown } = await timed({
				foreign: true,
				inactive: true,
			});
			await took(unknown);
			expect(await took(right)).toBe(100);
		});

		it('does not pad a success', async () => {
			const { auth, clock, unknown, took } = await timed();
			await took(unknown);
			const start = clock.now().getTime();
			await auth.signIn(right);
			// One verify at the old hash's cost, no wait; the hash is rewritten.
			expect(clock.now().getTime() - start).toBe(90);
		});

		it('equals the unknown login once one has been seen', async () => {
			const { counts, took, unknown } = await timed();
			expect(await took(unknown)).toBe(100);
			expect(await took(wrong)).toBe(100);
			// No extra verify: the unknown login fed the estimate.
			expect(counts.dummy).toBe(0);
			expect(counts.current).toBe(2);
		});

		it('pads a foreign-prefix hash to one current-cost verify', async () => {
			const { counts, took } = await timed({ foreign: true });
			expect(await took(wrong)).toBeLessThanOrEqual(120);
			expect(counts.dummy).toBe(1);
			expect(await took(wrong)).toBe(100);
			// A second refusal pays no extra current-cost verify.
			expect(counts.current).toBe(1);
			expect(counts.foreign).toBe(2);
		});

		it('measures again after a dropped first measure', async () => {
			// A clock that did not move: the sample is dropped, no pad.
			const { counts, took } = await timed({ measureCosts: [0] });
			expect(await took(wrong)).toBe(90);
			expect(counts.dummy).toBe(1);
			expect(await took(wrong)).toBeLessThanOrEqual(190);
			expect(counts.dummy).toBe(2);
			expect(await took(wrong)).toBe(100);
			expect(counts.dummy).toBe(2);
		});

		it('discards a non-positive or over-5-second first sample', async () => {
			for (const cost of [0, 6000]) {
				const { counts, took, unknown } = await timed({
					unknownCosts: [cost],
				});
				await took(unknown);
				// No estimate was kept: the stale refusal measures once.
				expect(await took(wrong)).toBeLessThanOrEqual(190);
				expect(counts.dummy).toBe(1);
			}
		});

		it('discards a sample over ten times the estimate', async () => {
			const { counts, took, unknown } = await timed({
				unknownCosts: [100, 2000],
			});
			await took(unknown);
			await took(unknown);
			expect(await took(wrong)).toBe(100);
			expect(counts.dummy).toBe(0);
		});

		it('forgets a burst of load after 60 seconds', async () => {
			const { clock, took, unknown } = await timed({
				unknownCosts: [500, 500, 500, 500, 500],
			});
			for (let i = 0; i < 5; i += 1) await took(unknown);
			// While the burst lasts the estimate follows it.
			expect(await took(wrong)).toBe(500);
			clock.advance(61_000);
			await took(unknown); // a quiet one: 100 ms
			expect(await took(wrong)).toBe(100);
			// Every sample expired: the fastest still stands, never 0.
			clock.advance(61_000);
			expect(await took(wrong)).toBe(100);
		});

		it('falls back to the fastest sample once a burst has expired', async () => {
			const { clock, took, unknown } = await timed({
				unknownCosts: [100, 500, 500, 500],
			});
			for (let i = 0; i < 4; i += 1) await took(unknown);
			clock.advance(61_000);
			// No unknown login since: the minimum stands, not the burst.
			expect(await took(wrong)).toBe(100);
		});

		it('shares one measure between concurrent refusals', async () => {
			const { counts, auth } = await timed();
			const results = await Promise.allSettled([
				auth.signIn(wrong),
				auth.signIn(wrong),
			]);
			expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
			expect(counts.dummy).toBe(1);
		});

		it('surfaces a rejected measure and measures again next time', async () => {
			const { counts, auth, took } = await timed({ failMeasureOnce: true });
			await expect(auth.signIn(wrong)).rejects.toThrow('boom');
			expect(counts.dummy).toBe(1);
			expect(await took(wrong)).toBeLessThanOrEqual(190);
			expect(counts.dummy).toBe(2);
		});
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
