import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId, StoreFailure, type UserRecord } from '@softistx/janus';
import { BSON, type Db } from 'mongodb';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoStores,
	invitations,
	janusCollections,
	janusPartitionedCollections,
	partitionedInvitations,
	purgeMongoInvitationsPartition,
	purgeMongoStoresPartition,
	syncMongoInvitations,
	syncMongoInvitationsPartitioned,
	syncMongoStores,
	syncMongoStoresPartitioned,
} from './index';
import { PURGED } from './purge';

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

const at = new Date('2026-11-10T12:00:00.000Z');
const CUSTOM = 'orgInvites';

/** Partitions that must survive a purge of `a`: another one, and names that only look like it. */
const OTHERS = ['b', 'A', 'aa', 'a"', 'a","x', ' a'] as const;

/** A document as these specs seed and read it: a string key, and its partition when it has one. */
type Seeded = Record<'_id', string> & { partition?: string; createdAt: Date };

const names = (definitions: readonly { readonly name: string }[]) =>
	definitions.map((definition) => definition.name).sort();

const PARTITIONED = [
	...names(janusPartitionedCollections),
	partitionedInvitations.name,
	CUSTOM,
];
const DEFAULT = [...names(janusCollections), invitations.name];

async function fresh(): Promise<Db> {
	opened += 1;
	const db = server.client.db(`janusPurge${opened}`);
	await syncMongoStores(db);
	await syncMongoInvitations(db);
	await syncMongoStoresPartitioned(db);
	await syncMongoInvitationsPartitioned(db);
	await syncMongoInvitationsPartitioned(db, { collection: CUSTOM });
	return db;
}

/**
 * One document per partition in **every** partitioned collection, read from
 * `janusPartitionedCollections` and not from the purge's own list, and one in
 * every collection of the default layout. Written past the validators: what
 * matters here is where a document sits, not its shape.
 */
async function seed(db: Db, partitions: readonly string[]): Promise<void> {
	const raw = { bypassDocumentValidation: true };
	for (const name of PARTITIONED) {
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
	for (const name of DEFAULT) {
		await db
			.collection<Seeded>(name)
			.insertOne({ _id: `${name}-1`, createdAt: at }, raw);
	}
}

/** Every document of both layouts, as canonical extended JSON: equal strings are equal bytes. */
async function snapshot(
	db: Db,
	without?: { partition: string; of: readonly string[] },
): Promise<string> {
	const all: Record<string, unknown[]> = {};
	for (const name of [...DEFAULT, ...PARTITIONED]) {
		const documents = await db
			.collection<Seeded>(name)
			.find({}, { sort: { _id: 1 } })
			.toArray();
		all[name] = documents.filter(
			(document) =>
				without === undefined ||
				!without.of.includes(name) ||
				document.partition !== without.partition,
		);
	}
	return BSON.EJSON.stringify(all, { relaxed: false });
}

function userOf(email: string): UserRecord {
	return {
		id: mintId(),
		type: 'user',
		schemaVersion: '1',
		active: true,
		fields: { email },
		logins: [email],
		password: null,
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: null,
		version: 0,
		createdAt: at,
		updatedAt: at,
	};
}

const ZEROS = { users: 0, sessions: 0, tokens: 0, socialLinks: 0, passkeys: 0 };

describe('purgeMongoStoresPartition', () => {
	it('lists every collection of the partitioned identity layout', () => {
		expect(names(PURGED.map(([, definition]) => definition))).toEqual(
			names(janusPartitionedCollections),
		);
	});

	it('deletes every document of the partition in the five collections and leaves the other partitions, the invitations and the default layout byte for byte', async () => {
		const db = await fresh();
		await seed(db, ['a', ...OTHERS]);
		const stores = names(janusPartitionedCollections);
		const before = await snapshot(db, { partition: 'a', of: stores });

		const deleted = await purgeMongoStoresPartition(db, { partition: 'a' });

		expect(deleted).toEqual({
			users: 1,
			sessions: 1,
			tokens: 1,
			socialLinks: 1,
			passkeys: 1,
		});
		expect(await snapshot(db)).toBe(before);
		for (const name of stores) {
			expect(await db.collection(name).countDocuments({ partition: 'a' })).toBe(
				0,
			);
			expect(await db.collection(name).countDocuments()).toBe(OTHERS.length);
		}
		expect(
			await db
				.collection(partitionedInvitations.name)
				.countDocuments({ partition: 'a' }),
		).toBe(1);
	});

	it('answers zeros the second time, and for a partition that never existed', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		await purgeMongoStoresPartition(db, { partition: 'a' });
		const after = await snapshot(db);

		expect(await purgeMongoStoresPartition(db, { partition: 'a' })).toEqual(
			ZEROS,
		);
		expect(await purgeMongoStoresPartition(db, { partition: 'never' })).toEqual(
			ZEROS,
		);
		expect(await snapshot(db)).toBe(after);
	});

	it('removes the users the store of the partition wrote, and none of another store', async () => {
		const db = await fresh();
		const a = createMongoStores(db, { partition: 'a' });
		const b = createMongoStores(db, { partition: 'b' });
		const plain = createMongoStores(db);
		const inA = await a.users.insertUser(userOf('ada@example.test'));
		const inB = await b.users.insertUser(userOf('ada@example.test'));
		const inPlain = await plain.users.insertUser(userOf('ada@example.test'));

		const deleted = await purgeMongoStoresPartition(db, { partition: 'a' });

		expect(deleted.users).toBe(1);
		expect(await a.users.findUser(inA.id)).toBeNull();
		expect(
			await a.users.findUserByLogin('user', 'ada@example.test'),
		).toBeNull();
		expect((await b.users.findUser(inB.id))?.id).toBe(inB.id);
		expect((await plain.users.findUser(inPlain.id))?.id).toBe(inPlain.id);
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
				purgeMongoStoresPartition(db, options as never),
			).rejects.toBeInstanceOf(TypeError);
			await expect(
				purgeMongoInvitationsPartition(db, options as never),
			).rejects.toBeInstanceOf(TypeError);
		}
		await expect(
			purgeMongoStoresPartition(undefined as never, { partition: 'a' }),
		).rejects.toThrow('pass the Db');
		await expect(
			purgeMongoStoresPartition(db, { partition: '' }),
		).rejects.toThrow(
			'purgeMongoStoresPartition: partition must be a non-empty string',
		);
		await expect(
			purgeMongoInvitationsPartition(db, {} as never),
		).rejects.toThrow(
			'purgeMongoInvitationsPartition: partition must be a non-empty string',
		);
		await expect(
			purgeMongoInvitationsPartition(db, { partition: 'a', collection: '' }),
		).rejects.toThrow('collection is a non-empty string');
		expect(await snapshot(db)).toBe(before);
	});

	it('reports an outage as a StoreFailure, and finishes on the next run', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		await server.failAlways(['delete'], 91);
		try {
			await expect(
				purgeMongoStoresPartition(db, { partition: 'a' }),
			).rejects.toBeInstanceOf(StoreFailure);
			await expect(
				purgeMongoInvitationsPartition(db, { partition: 'a' }),
			).rejects.toBeInstanceOf(StoreFailure);
		} finally {
			await server.clearFailures();
		}

		expect(
			(await purgeMongoStoresPartition(db, { partition: 'a' })).users,
		).toBe(1);
	});
});

describe('purgeMongoInvitationsPartition', () => {
	it('deletes the invitations of the partition and leaves every other document byte for byte', async () => {
		const db = await fresh();
		await seed(db, ['a', ...OTHERS]);
		const before = await snapshot(db, {
			partition: 'a',
			of: [partitionedInvitations.name],
		});

		expect(
			await purgeMongoInvitationsPartition(db, { partition: 'a' }),
		).toEqual({ invitations: 1 });

		expect(await snapshot(db)).toBe(before);
		expect(
			await purgeMongoInvitationsPartition(db, { partition: 'a' }),
		).toEqual({ invitations: 0 });
		expect(await snapshot(db)).toBe(before);
	});

	it('purges the collection the application named, and only that one', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);
		const before = await snapshot(db, { partition: 'a', of: [CUSTOM] });

		expect(
			await purgeMongoInvitationsPartition(db, {
				partition: 'a',
				collection: CUSTOM,
			}),
		).toEqual({ invitations: 1 });

		expect(await snapshot(db)).toBe(before);
	});
});
