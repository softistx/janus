import { describe, expect, it } from 'bun:test';
import { createMemoryOAuthStore } from '../store/memory';
import { OAUTH_STORE_METHODS } from '../store/methods';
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
				'listClientGrants',
				'revokeClientGrants',
				'listBoundGrants',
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
