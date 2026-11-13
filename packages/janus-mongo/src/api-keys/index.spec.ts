import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import type { Document } from 'mongodb';
import { startMongo, type TestServer } from '../../test/server';
import { apiKeys } from '../collections';
import { createMongoApiKeys, syncMongoApiKeys } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

describe('syncMongoApiKeys()', () => {
	it('creates apiKeys with its four indexes, and a second run changes nothing', async () => {
		const db = server.client.db('janusApiKeysSync');
		const first = await syncMongoApiKeys(db);
		expect(first.map((report) => [report.name, report.created])).toEqual([
			['apiKeys', true],
		]);

		const indexes = await db.collection('apiKeys').indexes();
		const byName = Object.fromEntries(
			indexes.map((index) => [index.name, index]),
		);
		expect(byName.userId?.key).toEqual({ userId: 1, _id: 1 });
		expect(byName.bound?.key).toEqual({
			'bound.type': 1,
			'bound.id': 1,
			_id: 1,
		});
		expect(byName.bound?.partialFilterExpression).toEqual({
			'bound.type': { $exists: true },
		});
		expect(byName.expiry?.key).toEqual({ expiresAt: 1 });
		expect(byName.expiry?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);

		const second = await syncMongoApiKeys(db);
		expect(second.every((report) => !report.created)).toBe(true);
		expect(second.flatMap((report) => report.indexes.created)).toEqual([]);
		await db.dropDatabase();
	});
});

describe('createMongoApiKeys()', () => {
	it('touchApiKey is one conditional write: of concurrent calls on a stale key, one wins', async () => {
		const db = server.client.db('janusApiKeysTouch');
		await syncMongoApiKeys(db);
		const store = createMongoApiKeys(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		await store.insertApiKey({
			id: '0192ab00000070008000000000000001',
			userId: 'u1' as never,
			name: 'ci',
			secretHash: 'h',
			createdAt: at,
			expiresAt: new Date('2027-09-01T00:00:00.000Z'),
			lastUsedAt: null,
			revokedAt: null,
		});

		const now = new Date('2026-09-02T00:00:00.000Z');
		const results = await Promise.all(
			Array.from({ length: 8 }, () =>
				store.touchApiKey('0192ab00000070008000000000000001', now, now),
			),
		);
		expect(results.filter(Boolean)).toHaveLength(1);
		expect(
			(await store.findApiKey('0192ab00000070008000000000000001'))?.lastUsedAt,
		).toEqual(now);
		await db.dropDatabase();
	});

	it('stores the record under _id and renames nothing else', async () => {
		const db = server.client.db('janusApiKeysShape');
		await syncMongoApiKeys(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		await createMongoApiKeys(db).insertApiKey({
			id: 'k1',
			userId: 'u1' as never,
			name: 'ci',
			secretHash: 'h',
			createdAt: at,
			expiresAt: at,
			lastUsedAt: null,
			revokedAt: null,
		});
		const stored: unknown = await db
			.collection<Document>('apiKeys')
			.findOne({});
		expect(stored).toEqual({
			_id: 'k1',
			userId: 'u1',
			name: 'ci',
			secretHash: 'h',
			createdAt: at,
			expiresAt: at,
			lastUsedAt: null,
			revokedAt: null,
		});
		expect(apiKeys.name).toBe('apiKeys');
		await db.dropDatabase();
	});

	it('stores scopes, bound and expiryNotifiedAt as fields of their own, and reads them back', async () => {
		const db = server.client.db('janusApiKeysBound');
		await syncMongoApiKeys(db);
		const store = createMongoApiKeys(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		const bound = { type: 'workspace', id: 'w1' };
		await store.insertApiKey({
			id: 'k1',
			userId: 'u1' as never,
			name: 'agent',
			secretHash: 'h',
			createdAt: at,
			expiresAt: new Date('2026-10-01T00:00:00.000Z'),
			lastUsedAt: null,
			revokedAt: null,
			scopes: ['mcp:read'],
			bound,
		});

		expect(await store.markApiKeyExpiryNotified?.('k1', at)).toBe(true);
		expect(await store.markApiKeyExpiryNotified?.('k1', at)).toBe(false);
		expect(
			await db.collection<Document>('apiKeys').findOne({ _id: 'k1' } as never),
		).toMatchObject({ scopes: ['mcp:read'], bound, expiryNotifiedAt: at });
		expect(await store.findApiKey('k1')).toMatchObject({
			scopes: ['mcp:read'],
			bound,
			expiryNotifiedAt: at,
		});

		// The bound list is served by its index, not a collection scan.
		const plan = await db
			.collection('apiKeys')
			.find({ 'bound.type': 'workspace', 'bound.id': 'w1' })
			.sort({ _id: 1 })
			.explain();
		expect(JSON.stringify(plan['queryPlanner'])).toContain(
			'"indexName":"bound"',
		);
		await db.dropDatabase();
	});
});
