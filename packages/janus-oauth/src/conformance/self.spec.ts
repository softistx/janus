import { describe, expect, it } from 'bun:test';
import { createMemoryOAuthStore } from '../store/memory';
import {
	OAUTH_DEVICE_METHODS,
	OAUTH_SESSION_REVOCATION_METHODS,
	OAUTH_STORE_METHODS,
	OAUTH_UNDO_METHODS,
} from '../store/methods';
import type { OAuthStore } from '../store/types';
import {
	allOAuthStoreCases,
	describeOAuthStores,
	runOAuthStoreCase,
} from './describe';
import { referenceOAuthStoreHarness } from './reference';

// The suite proved against the reference store, outages included, before any
// adapter runs it.
describeOAuthStores({
	name: 'the reference store',
	harness: referenceOAuthStoreHarness(),
	runner: { describe, it },
});

/** The case of that id, or a failure: a renamed case must fail here, loudly. */
function caseOf(id: string) {
	const found = allOAuthStoreCases.find((one) => one.id === id);
	if (found === undefined) throw new Error(`no ${id} case`);
	return found;
}

/** A harness opening `store` as it stands, with faults that do nothing. */
const harnessOf = (store: OAuthStore) => ({
	open: async () => ({ store, faults: { async fail() {} } }),
});

describe('the store suite itself', () => {
	it('covers every method of the port with an outage case', () => {
		expect(
			allOAuthStoreCases
				.filter((one) => one.group === 'outage')
				.map((one) => one.id)
				.sort(),
		).toEqual(
			[
				...OAUTH_STORE_METHODS,
				'listClients',
				'countClients',
				'listClientGrants',
				'revokeClientGrants',
				'listBoundGrants',
				'listGrantsBySid',
				...OAUTH_DEVICE_METHODS,
				...OAUTH_UNDO_METHODS,
				...OAUTH_SESSION_REVOCATION_METHODS,
				'claimRefreshReuse',
				'revokeTokenChain',
			]
				.sort()
				.map((method) => `outage.${method}`)
				.sort(),
		);
	});

	it('gives every case a unique id', () => {
		const ids = allOAuthStoreCases.map((one) => one.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('fails a store whose spend reads, then writes after an await: two spends of one code both win', async () => {
		const inner = createMemoryOAuthStore();
		const racy: OAuthStore = {
			...inner,
			consumeOAuthCode: async (hash, now) => {
				const seen = await inner.consumeOAuthCode(hash, now);
				await new Promise((resolve) => setTimeout(resolve, 1));
				return seen.status === 'replayed'
					? { status: 'consumed', code: seen.code }
					: seen;
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('codes.concurrent'), harnessOf(racy)),
		).rejects.toThrow('concurrent spends');
	});

	it('fails a store whose rotation answers rotated twice', async () => {
		const inner = createMemoryOAuthStore();
		const racy: OAuthStore = {
			...inner,
			rotateRefreshToken: async (hash, next, now) => {
				const seen = await inner.rotateRefreshToken(hash, next, now);
				return seen.status === 'reused'
					? { status: 'rotated', previous: seen.previous }
					: seen;
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('tokens.rotateConcurrent'), harnessOf(racy)),
		).rejects.toThrow('concurrent rotations');
	});

	it('fails a store whose reuse claim reads the count, then writes it', async () => {
		const inner = createMemoryOAuthStore();
		let used = 0;
		const racy: OAuthStore = {
			...inner,
			claimRefreshReuse: async (_hash, limit) => {
				const seen = used;
				await new Promise((resolve) => setTimeout(resolve, 1));
				if (seen >= limit) return false;
				used = seen + 1;
				return true;
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('tokens.claimReuseConcurrent'), harnessOf(racy)),
		).rejects.toThrow('concurrent claims');
	});

	it('skips the reuse claim cases, with the reason, on a store without it', async () => {
		const { claimRefreshReuse: _, ...without } = createMemoryOAuthStore();
		for (const id of ['tokens.claimReuse', 'outage.claimRefreshReuse']) {
			expect(await runOAuthStoreCase(caseOf(id), harnessOf(without))).toEqual({
				skipped: expect.stringContaining('claimRefreshReuse not implemented'),
			});
		}
	});

	it('skips the chain cases, with the reason, on a store without them', async () => {
		const { revokeTokenChain: _, ...without } = createMemoryOAuthStore();
		for (const id of ['tokens.chainRevoke', 'outage.revokeTokenChain']) {
			expect(await runOAuthStoreCase(caseOf(id), harnessOf(without))).toEqual({
				skipped: expect.stringContaining('revokeTokenChain not implemented'),
			});
		}
	});

	it('fails a store whose poll hands an approval over twice', async () => {
		const inner = createMemoryOAuthStore();
		const racy: OAuthStore = {
			...inner,
			pollDeviceAuthorization: async (hash, now, expect) => {
				const seen = await inner.pollDeviceAuthorization?.(hash, now, expect);
				return seen?.status === 'replayed'
					? { status: 'approved', authorization: seen.authorization }
					: (seen ?? { status: 'absent' });
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('device.pollConcurrent'), harnessOf(racy)),
		).rejects.toThrow('exactly one approved');
	});

	it('fails a store whose slow_down does not persist the interval', async () => {
		const inner = createMemoryOAuthStore();
		const forgetful: OAuthStore = {
			...inner,
			pollDeviceAuthorization: async (hash, now, expect) => {
				const seen = await inner.pollDeviceAuthorization?.(hash, now, expect);
				return seen?.status === 'slow_down'
					? { status: 'pending' }
					: (seen ?? { status: 'absent' });
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('device.pollPending'), harnessOf(forgetful)),
		).rejects.toThrow();
	});

	it('skips the device cases, with the reason, on a store without the capability', async () => {
		const {
			insertDeviceAuthorization: _a,
			findDeviceAuthorization: _b,
			decideDeviceAuthorization: _c,
			pollDeviceAuthorization: _d,
			...without
		} = createMemoryOAuthStore();
		const outcome = await runOAuthStoreCase(caseOf('device.roundTrip'), {
			open: async () => ({ store: without }),
		});
		expect(outcome).toEqual({
			skipped: expect.stringContaining('device capability not implemented'),
		});
	});

	it('skips the device outage cases, with the reason, on a store without the capability', async () => {
		const {
			insertDeviceAuthorization: _a,
			findDeviceAuthorization: _b,
			decideDeviceAuthorization: _c,
			pollDeviceAuthorization: _d,
			...without
		} = createMemoryOAuthStore();
		for (const method of OAUTH_DEVICE_METHODS) {
			expect(
				await runOAuthStoreCase(caseOf(`outage.${method}`), harnessOf(without)),
			).toEqual({
				skipped: expect.stringContaining('device capability not implemented'),
			});
		}
	});

	it('fails a store whose spent approval does not answer denied (a replay would revoke the re-opened grant)', async () => {
		const inner = createMemoryOAuthStore();
		const replaying: OAuthStore = {
			...inner,
			pollDeviceAuthorization: async (hash, now, expect) => {
				const seen = await inner.pollDeviceAuthorization?.(hash, now, expect);
				return seen?.status === 'denied'
					? { status: 'expired' }
					: (seen ?? { status: 'absent' });
			},
		};
		await expect(
			runOAuthStoreCase(
				caseOf('device.revokeSpendsApproval'),
				harnessOf(replaying),
			),
		).rejects.toThrow('answers denied, never replayed');
	});

	it('fails a store that does not slow down an approved record polled too fast', async () => {
		const inner = createMemoryOAuthStore();
		const lenient: OAuthStore = {
			...inner,
			pollDeviceAuthorization: async (hash, now, expect) => {
				const seen = await inner.pollDeviceAuthorization?.(hash, now, expect);
				return seen?.status === 'slow_down'
					? { status: 'pending' }
					: (seen ?? { status: 'absent' });
			},
		};
		await expect(
			runOAuthStoreCase(
				caseOf('device.pollApprovedTooFast'),
				harnessOf(lenient),
			),
		).rejects.toThrow('slow_down');
	});

	it('fails a store whose restoreGrant reads, then writes after an await: two undos of one state both win', async () => {
		const inner = createMemoryOAuthStore();
		const racy: OAuthStore = {
			...inner,
			restoreGrant: async (left, previous, at) => {
				const seen = await inner.findGrant(left.id);
				await new Promise((resolve) => setTimeout(resolve, 1));
				if (seen === null || seen.revokedAt !== null) return false;
				await inner.restoreGrant?.(left, previous, at);
				return true;
			},
		};
		await expect(
			runOAuthStoreCase(caseOf('grants.undo.concurrent'), harnessOf(racy)),
		).rejects.toThrow('concurrent calls wrote');
	});

	it('fails a store with only half of the undo capability', async () => {
		const { restoreGrant: _, ...half } = createMemoryOAuthStore();
		await expect(
			runOAuthStoreCase(caseOf('grants.undo.restore'), harnessOf(half)),
		).rejects.toThrow('both methods or neither');
	});

	it('fails a store with only half of the sessionRevocation capability', async () => {
		const { isSessionRevoked: _, ...half } = createMemoryOAuthStore();
		await expect(
			runOAuthStoreCase(
				caseOf('grants.revokeSessionTombstone'),
				harnessOf(half),
			),
		).rejects.toThrow('both methods or neither');
	});

	it('fails a store that revokes a session without keeping a tombstone', async () => {
		const inner = createMemoryOAuthStore();
		const forgetful: OAuthStore = {
			...inner,
			isSessionRevoked: async () => false,
		};
		await expect(
			runOAuthStoreCase(
				caseOf('grants.revokeSessionTombstone'),
				harnessOf(forgetful),
			),
		).rejects.toThrow('until its `until`');
	});

	it('fails a store that answers absent for an outage', async () => {
		const inner = createMemoryOAuthStore();
		const swallowing: OAuthStore = {
			...inner,
			consumeOAuthCode: async () => ({ status: 'absent' }),
		};
		await expect(
			runOAuthStoreCase(
				caseOf('outage.consumeOAuthCode'),
				harnessOf(swallowing),
			),
		).rejects.toThrow('should reject');
	});

	it('skips the outage cases, with the reason, when no faults are provided', async () => {
		const outcome = await runOAuthStoreCase(caseOf('outage.findClient'), {
			open: async () => ({ store: createMemoryOAuthStore() }),
		});
		expect(outcome).toEqual({
			skipped: expect.stringContaining('faults not provided'),
		});
	});
});
