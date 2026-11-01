import { describe, expect, it } from 'bun:test';
import { createMemoryApiKeys } from '../../auth/port/memory';
import { StoreFailure } from '../../errors/janus-error';
import {
	allApiKeyCases,
	describeApiKeyStores,
	runApiKeyCase,
} from './describe';
import { referenceApiKeyHarness } from './reference';

// The suite proved against the reference store, outages included, before any
// adapter runs it.
describeApiKeyStores({
	name: 'the reference API key store',
	harness: referenceApiKeyHarness(),
	runner: { describe, it },
});

describe('the API key suite itself', () => {
	it('covers every method of the port with an outage case', () => {
		expect(
			allApiKeyCases.filter((c) => c.group === 'outage').map((c) => c.id),
		).toEqual([
			'outage.insertApiKey',
			'outage.findApiKey',
			'outage.listUserApiKeys',
			'outage.touchApiKey',
			'outage.revokeApiKey',
			'outage.revokeUserApiKeys',
			'outage.deleteUserApiKeys',
			'outage.deleteExpiredApiKeys',
		]);
	});

	it('gives every case a unique id', () => {
		const ids = allApiKeyCases.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('fails a store that answers null for an outage', async () => {
		const outage = allApiKeyCases.find((c) => c.id === 'outage.findApiKey');
		if (outage === undefined) throw new Error('no outage.findApiKey case');
		let failing = false;
		const inner = createMemoryApiKeys();
		const swallowing = {
			...inner,
			findApiKey: async (id: string) => (failing ? null : inner.findApiKey(id)),
		};

		await expect(
			runApiKeyCase(outage, {
				open: async () => ({
					store: swallowing,
					faults: {
						async fail() {
							failing = true;
						},
					},
				}),
			}),
		).rejects.toThrow('should reject');
	});

	it('fails a store whose touch lets two concurrent callers win', async () => {
		const touch = allApiKeyCases.find(
			(c) => c.id === 'apiKeys.touch.concurrent',
		);
		if (touch === undefined) throw new Error('no concurrent touch case');
		const inner = createMemoryApiKeys();
		const racy = {
			...inner,
			touchApiKey: async () => true,
		};

		await expect(
			runApiKeyCase(touch, { open: async () => ({ store: racy }) }),
		).rejects.toThrow('exactly one');
	});

	it('fails a store whose revoke overwrites the first revokedAt', async () => {
		const revoke = allApiKeyCases.find((c) => c.id === 'apiKeys.revoke');
		if (revoke === undefined) throw new Error('no revoke case');
		const inner = createMemoryApiKeys();
		const records = new Map<string, Date>();
		const overwriting = {
			...inner,
			findApiKey: async (id: string) => {
				const found = await inner.findApiKey(id);
				const last = records.get(id);
				return found && last ? { ...found, revokedAt: last } : found;
			},
			revokeApiKey: async (id: string, at: Date) => {
				records.set(id, at);
				return inner.revokeApiKey(id, at);
			},
		};

		await expect(
			runApiKeyCase(revoke, { open: async () => ({ store: overwriting }) }),
		).rejects.toThrow('first revokedAt');
	});

	it('reports a run without faults, never passes over it', async () => {
		const outage = allApiKeyCases.find((c) => c.id === 'outage.touchApiKey');
		if (outage === undefined) throw new Error('no outage.touchApiKey case');

		expect(
			await runApiKeyCase(outage, {
				open: async () => ({ store: createMemoryApiKeys() }),
			}),
		).toEqual({ skipped: expect.stringContaining('faults not provided') });
	});

	it('accepts a StoreFailure as the outage error', () => {
		expect(
			new StoreFailure('x', { slot: 'apiKeys', operation: 'y' }).code,
		).toBe('STORE_FAILED');
	});
});
