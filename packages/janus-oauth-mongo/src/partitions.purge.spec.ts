import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId, StoreFailure } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import { BSON, type Db } from 'mongodb';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoOAuth,
	oauthCollections,
	oauthPartitionedCollections,
	purgeMongoOAuthPartition,
	syncMongoOAuth,
	syncMongoOAuthPartitioned,
} from './index';
import { PURGED } from './purge';

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

const at = new Date('2026-11-10T12:00:00Z');

/** Partitions that must survive a purge of `a`: another one, and names that only look like it. */
const OTHERS = ['b', 'A', 'aa', 'a"', 'a","x', ' a', 'default'] as const;

/** A document as these specs seed and read it: a string key, and its partition when it has one. */
type Seeded = Record<'_id', string> & { partition?: string; createdAt: Date };

const names = (definitions: readonly { readonly name: string }[]) =>
	definitions.map((definition) => definition.name).sort();

async function fresh(): Promise<Db> {
	opened += 1;
	const db = server.client.db(`oauthPurge${opened}`);
	await syncMongoOAuth(db);
	await syncMongoOAuthPartitioned(db);
	return db;
}

/**
 * One document per partition in **every** collection of the partitioned
 * layout, read from `oauthPartitionedCollections` and not from the purge's
 * own list, and one in every collection of the default layout. Written past
 * the validators: what matters here is where a document sits, not its shape.
 */
async function seed(db: Db, partitions: readonly string[]): Promise<void> {
	const raw = { bypassDocumentValidation: true };
	for (const { name } of oauthPartitionedCollections) {
		for (const partition of partitions) {
			await db.collection<Seeded>(name).insertOne(
				{
					_id: JSON.stringify([partition, `${name}-1`]),
					partition,
					createdAt: at,
				},
				raw,
			);
		}
	}
	for (const { name } of oauthCollections) {
		if (name === 'oauthSigningKeys') continue; // partitioned already, seeded above
		await db
			.collection<Seeded>(name)
			.insertOne({ _id: `${name}-1`, createdAt: at }, raw);
	}
}

/** Every document of both layouts, as canonical extended JSON: equal strings are equal bytes. */
async function snapshot(db: Db, without?: string): Promise<string> {
	const all: Record<string, unknown[]> = {};
	for (const name of new Set([
		...names(oauthCollections),
		...names(oauthPartitionedCollections),
	])) {
		const documents = await db
			.collection<Seeded>(name)
			.find({}, { sort: { _id: 1 } })
			.toArray();
		all[name] = documents.filter(
			(document) => without === undefined || document.partition !== without,
		);
	}
	return BSON.EJSON.stringify(all, { relaxed: false });
}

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

describe('purgeMongoOAuthPartition', () => {
	it('lists every collection of the partitioned layout, signing keys included', () => {
		expect(names(PURGED.map(([, definition]) => definition))).toEqual(
			names(oauthPartitionedCollections),
		);
	});

	it('deletes every document of the partition in every collection and leaves the other partitions and the default layout byte for byte', async () => {
		const db = await fresh();
		await seed(db, ['a', ...OTHERS]);
		const before = await snapshot(db, 'a');

		const deleted = await purgeMongoOAuthPartition(db, { partition: 'a' });

		expect(deleted).toEqual({
			clients: 1,
			requests: 1,
			codes: 1,
			deviceAuthorizations: 1,
			grants: 1,
			accessTokens: 1,
			refreshTokens: 1,
			signingKeys: 1,
		});
		expect(await snapshot(db)).toBe(before);
		for (const { name } of oauthPartitionedCollections) {
			expect(await db.collection(name).countDocuments({ partition: 'a' })).toBe(
				0,
			);
			expect(await db.collection(name).countDocuments()).toBe(OTHERS.length);
		}
	});

	it('answers zeros the second time, and for a partition that never existed', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);
		const zeros = {
			clients: 0,
			requests: 0,
			codes: 0,
			deviceAuthorizations: 0,
			grants: 0,
			accessTokens: 0,
			refreshTokens: 0,
			signingKeys: 0,
		};

		await purgeMongoOAuthPartition(db, { partition: 'a' });
		const after = await snapshot(db);

		expect(await purgeMongoOAuthPartition(db, { partition: 'a' })).toEqual(
			zeros,
		);
		expect(await purgeMongoOAuthPartition(db, { partition: 'never' })).toEqual(
			zeros,
		);
		expect(await snapshot(db)).toBe(after);
	});

	it('removes what the store of the partition wrote, and nothing of another store', async () => {
		const db = await fresh();
		const a = createMongoOAuth(db, { partition: 'a' });
		const b = createMongoOAuth(db, { partition: 'b' });
		const plain = createMongoOAuth(db);
		const grant = grantOf('grant-1');
		await a.upsertGrant(grant);
		await b.upsertGrant(grant);
		await plain.upsertGrant(grant);

		const deleted = await purgeMongoOAuthPartition(db, { partition: 'a' });

		expect(deleted.grants).toBe(1);
		expect(await a.findGrant('grant-1')).toBeNull();
		expect(await b.findGrant('grant-1')).toEqual(grant);
		expect(await plain.findGrant('grant-1')).toEqual(grant);
	});

	it('refuses a missing, empty or non-string partition before deleting anything', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);
		const before = await snapshot(db);
		const bad = [
			undefined,
			null,
			{},
			{ partition: '' },
			{ partition: undefined },
			{ partition: null },
			{ partition: 1 },
			{ partition: ['a'] },
			{ partition: { $ne: 'b' } },
			'a',
		];

		for (const options of bad) {
			await expect(
				purgeMongoOAuthPartition(db, options as never),
			).rejects.toBeInstanceOf(TypeError);
		}
		await expect(
			purgeMongoOAuthPartition(undefined as never, { partition: 'a' }),
		).rejects.toThrow('pass the Db');
		await expect(
			purgeMongoOAuthPartition(db, { partition: '' }),
		).rejects.toThrow(
			'purgeMongoOAuthPartition: partition must be a non-empty string',
		);
		expect(await snapshot(db)).toBe(before);
	});

	it('keeps the signing keys with signingKeys: false', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		const deleted = await purgeMongoOAuthPartition(db, {
			partition: 'a',
			signingKeys: false,
		});

		expect(deleted).toMatchObject({ clients: 1, signingKeys: 0 });
		expect(
			await db
				.collection('oauthSigningKeys')
				.countDocuments({ partition: 'a' }),
		).toBe(1);
		await expect(
			purgeMongoOAuthPartition(db, {
				partition: 'a',
				signingKeys: 'no' as never,
			}),
		).rejects.toThrow('signingKeys is a boolean');
	});

	it('asks what to do with the signing keys of the partition named default, which an unpartitioned deployment shares', async () => {
		const db = await fresh();
		await seed(db, ['default', 'b']);
		const before = await snapshot(db);

		await expect(
			purgeMongoOAuthPartition(db, { partition: 'default' }),
		).rejects.toThrow("the signing keys of the partition 'default'");
		expect(await snapshot(db)).toBe(before);

		expect(
			await purgeMongoOAuthPartition(db, {
				partition: 'default',
				signingKeys: false,
			}),
		).toMatchObject({ clients: 1, grants: 1, signingKeys: 0 });
		expect(
			await purgeMongoOAuthPartition(db, {
				partition: 'default',
				signingKeys: true,
			}),
		).toMatchObject({ clients: 0, signingKeys: 1 });
	});

	it('reports an outage as a StoreFailure, and finishes on the next run', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		await server.failAlways(['delete'], 91);
		try {
			await expect(
				purgeMongoOAuthPartition(db, { partition: 'a' }),
			).rejects.toBeInstanceOf(StoreFailure);
		} finally {
			await server.clearFailures();
		}

		expect(
			(await purgeMongoOAuthPartition(db, { partition: 'a' })).clients,
		).toBe(1);
	});
});
