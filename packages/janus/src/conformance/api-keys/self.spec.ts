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
			'outage.listBoundApiKeys',
			'outage.revokeBoundApiKeys',
			'outage.listUserBoundApiKeys',
			'outage.listExpiringApiKeys',
			'outage.markApiKeyExpiryNotified',
			'outage.updateApiKey',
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

	it('skips the bound and expiry cases, with the reason, for a store without them', async () => {
		const {
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			listUserBoundApiKeys: _u,
			listExpiringApiKeys: _e,
			markApiKeyExpiryNotified: _m,
			...required
		} = createMemoryApiKeys();
		const open = async () => ({ store: required });
		const byId = (id: string) => {
			const found = allApiKeyCases.find((c) => c.id === id);
			if (found === undefined) throw new Error(`no ${id} case`);
			return found;
		};

		expect(await runApiKeyCase(byId('apiKeys.bound.list'), { open })).toEqual({
			skipped: expect.stringContaining('listBoundApiKeys'),
		});
		expect(await runApiKeyCase(byId('apiKeys.expiring'), { open })).toEqual({
			skipped: expect.stringContaining('listExpiringApiKeys'),
		});
		expect(
			await runApiKeyCase(byId('outage.revokeBoundApiKeys'), {
				open: async () => ({
					store: required,
					faults: { async fail() {} },
				}),
			}),
		).toEqual({ skipped: expect.stringContaining('revokeBoundApiKeys') });
	});

	it('fails a store that drops what binds a key', async () => {
		const insert = allApiKeyCases.find((c) => c.id === 'apiKeys.bound.insert');
		if (insert === undefined) throw new Error('no bound insert case');
		const inner = createMemoryApiKeys();
		const dropping = {
			...inner,
			insertApiKey: async (
				record: Parameters<typeof inner.insertApiKey>[0],
			) => {
				const { scopes: _s, bound: _b, ...rest } = record;
				await inner.insertApiKey(rest);
			},
		};

		await expect(
			runApiKeyCase(insert, { open: async () => ({ store: dropping }) }),
		).rejects.toThrow('scopes and the bound object');
	});

	it('fails a store whose listUserBoundApiKeys ignores the user', async () => {
		const list = allApiKeyCases.find((c) => c.id === 'apiKeys.userBound.list');
		if (list === undefined) throw new Error('no userBound list case');
		const inner = createMemoryApiKeys();
		const ignoring = {
			...inner,
			listUserBoundApiKeys: (
				_userId: string,
				bound: Parameters<typeof inner.listUserBoundApiKeys>[1],
				page: Parameters<typeof inner.listUserBoundApiKeys>[2],
			) => {
				return bound === null
					? inner.listUserBoundApiKeys(_userId, bound, page)
					: inner.listBoundApiKeys(bound, page);
			},
		};

		await expect(
			runApiKeyCase(list, { open: async () => ({ store: ignoring }) }),
		).rejects.toThrow('the second page');
	});

	it('fails a store whose expiry notice lets two concurrent callers win', async () => {
		const mark = allApiKeyCases.find(
			(c) => c.id === 'apiKeys.expiryNotified.concurrent',
		);
		if (mark === undefined) throw new Error('no concurrent notice case');
		const racy = {
			...createMemoryApiKeys(),
			markApiKeyExpiryNotified: async () => true,
		};

		await expect(
			runApiKeyCase(mark, { open: async () => ({ store: racy }) }),
		).rejects.toThrow('exactly one');
	});

	it('accepts a StoreFailure as the outage error', () => {
		expect(
			new StoreFailure('x', { slot: 'apiKeys', operation: 'y' }).code,
		).toBe('STORE_FAILED');
	});
});
