import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoOAuth,
	syncMongoOAuth,
	syncMongoOAuthPartitioned,
} from './index';

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

const at = new Date('2026-11-10T12:00:00Z');

function grantOf(id: string): OAuthGrantRecord {
	return {
		id,
		userId: mintId(at.getTime()),
		clientId: 'client-1',
		resource: 'https://api.example.test/mcp',
		scopes: ['read'],
		createdAt: at,
		updatedAt: at,
		revokedAt: null,
	};
}

async function fresh() {
	opened += 1;
	const db = server.client.db(`oauthPartitions${opened}`);
	await syncMongoOAuthPartitioned(db);
	return db;
}

describe('partitioned storage', () => {
	it('keeps the same user, client and resource in two partitions, each with its own grant', async () => {
		const db = await fresh();
		const a = createMongoOAuth(db, { partition: 'a' });
		const b = createMongoOAuth(db, { partition: 'b' });
		const grant = grantOf('grant-1');

		await a.upsertGrant(grant);
		expect(await b.findGrant('grant-1')).toBeNull();
		expect(
			await b.findUserGrant(grant.userId, grant.clientId, grant.resource),
		).toBeNull();
		await b.upsertGrant({ ...grant, id: 'grant-2' });

		expect((await a.listUserGrants(grant.userId)).map((g) => g.id)).toEqual([
			'grant-1',
		]);
		expect((await b.listUserGrants(grant.userId)).map((g) => g.id)).toEqual([
			'grant-2',
		]);

		// A revoke, a delete and a sweep by resource stay inside their partition.
		expect(await a.revokeUserGrants(grant.userId, at)).toBe(1);
		expect((await b.findGrant('grant-2'))?.revokedAt).toBeNull();
		expect(
			(
				await a.revokeGrantsByResource({ equals: grant.resource }, at, {
					dryRun: true,
				})
			).grants,
		).toBe(0);
		expect(await a.deleteUserGrants(grant.userId)).toBe(1);
		expect(await b.listUserGrants(grant.userId)).toHaveLength(1);
		await db.dropDatabase();
	});

	it('stores a partitioned document under a key of the partition, with its partition', async () => {
		const db = await fresh();
		await createMongoOAuth(db, { partition: 'a' }).upsertClient({
			id: 'client-1',
			name: 'Example',
			redirectUris: ['https://client.example.test/callback'],
			source: 'registered',
			createdAt: at,
			expiresAt: null,
		});
		const stored = await db
			.collection('oauthPartitionedClients')
			.find()
			.toArray();
		expect(stored).toHaveLength(1);
		expect(stored[0]).toMatchObject({
			_id: JSON.stringify(['a', 'client-1']),
			partition: 'a',
		});
		await db.dropDatabase();
	});

	it('leaves the default layout as it was: a plain _id, no partition field, no other collection', async () => {
		opened += 1;
		const db = server.client.db(`oauthPartitions${opened}`);
		await syncMongoOAuth(db);
		await createMongoOAuth(db).upsertClient({
			id: 'client-1',
			name: 'Example',
			redirectUris: ['https://client.example.test/callback'],
			source: 'registered',
			createdAt: at,
			expiresAt: null,
		});
		const stored: unknown[] = await db
			.collection('oauthClients')
			.find()
			.toArray();
		expect(stored).toEqual([
			{
				_id: 'client-1',
				name: 'Example',
				redirectUris: ['https://client.example.test/callback'],
				source: 'registered',
				createdAt: at,
				expiresAt: null,
			},
		]);
		const names = (await db.listCollections().toArray()).map((c) => c.name);
		expect(names.filter((n) => n.includes('Partitioned'))).toEqual([]);
		await db.dropDatabase();
	});

	it('refuses a partition that is not a non-empty string', () => {
		const db = server.client.db('oauthPartitionsWiring');
		for (const partition of ['', 1, null, undefined]) {
			expect(() => createMongoOAuth(db, { partition } as never)).toThrow(
				'createMongoOAuth: partition must be a non-empty string',
			);
		}
	});
});
