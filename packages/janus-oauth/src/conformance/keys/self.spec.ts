import { describe, expect, it } from 'bun:test';
import { createMemorySigningKeys, SIGNING_KEY_STORE_METHODS } from '../../keys';
import {
	allSigningKeyStoreCases,
	describeSigningKeyStores,
	runSigningKeyStoreCase,
} from './describe';
import { referenceSigningKeyStoreHarness } from './reference';

describeSigningKeyStores({
	name: 'the reference signing-key store',
	harness: referenceSigningKeyStoreHarness(),
	runner: { describe, it },
});

const caseOf = (id: string) => {
	const found = allSigningKeyStoreCases.find((one) => one.id === id);
	if (found === undefined) throw new Error(`no ${id} case`);
	return found;
};

describe('the signing-key suite itself', () => {
	it('covers every method of the port with an outage case', () => {
		expect(
			allSigningKeyStoreCases
				.filter((one) => one.group === 'outage')
				.map((one) => one.id),
		).toEqual(SIGNING_KEY_STORE_METHODS.map((method) => `outage.${method}`));
	});

	it('fails a store whose promote reads, then writes after an await', async () => {
		const inner = createMemorySigningKeys();
		const racy = {
			...inner,
			promote: async (kid: string, at: Date, until: Date) => {
				const keys = await inner.findKeys(at);
				await Promise.resolve();
				const next = keys.find((key) => key.kid === kid);
				if (next?.status !== 'next') return false;
				await inner.promote(kid, at, until);
				return true;
			},
		};
		await expect(
			runSigningKeyStoreCase(caseOf('keys.promoteOnce'), {
				open: async () => ({ store: racy }),
			}),
		).rejects.toThrow('exactly one');
	});

	it('fails a store that answers a retired key past its publishUntil', async () => {
		const inner = createMemorySigningKeys();
		const leaky = {
			...inner,
			findKeys: async () => inner.findKeys(new Date(0)),
		};
		await expect(
			runSigningKeyStoreCase(caseOf('keys.retiredPublished'), {
				open: async () => ({ store: leaky }),
			}),
		).rejects.toThrow();
	});

	it('reports the outage cases as skipped without faults', async () => {
		const outcome = await runSigningKeyStoreCase(caseOf('outage.findKeys'), {
			open: async () => ({ store: createMemorySigningKeys() }),
		});
		expect('skipped' in outcome).toBe(true);
	});
});
