import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../../test/server';
import { createMongoInvitations, syncMongoInvitations } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

describe('syncMongoInvitations()', () => {
	it('creates its indexes, and a second run changes nothing', async () => {
		const db = server.client.db('janusInvitationsSync');
		const first = await syncMongoInvitations(db);
		expect(first.map((report) => [report.name, report.created])).toEqual([
			['invitations', true],
		]);

		const indexes = await db.collection('invitations').indexes();
		const byName = Object.fromEntries(
			indexes.map((index) => [index.name, index]),
		);
		expect(byName.codeHashUnique?.unique).toBe(true);
		expect(byName.pendingUnique?.unique).toBe(true);
		expect(byName.pendingUnique?.key).toEqual({ scope: 1, email: 1 });
		expect(byName.pendingUnique?.partialFilterExpression).toEqual({
			status: 'pending',
		});
		expect(byName.scopeRef?.key).toEqual({ scope: 1, ref: 1, _id: 1 });
		expect(byName.expiry?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);

		const second = await syncMongoInvitations(db);
		expect(second.flatMap((report) => report.indexes.created)).toEqual([]);
		await db.dropDatabase();
	});
});

describe('createMongoInvitations()', () => {
	it('stores the record under _id and renames nothing else', async () => {
		const db = server.client.db('janusInvitationsShape');
		await syncMongoInvitations(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		const record = {
			id: 'i1',
			scope: 'org',
			email: 'a@example.com',
			name: 'A',
			role: 'member',
			locale: null,
			ref: 'person-1',
			codeHash: 'h',
			invitedBy: 'u1' as never,
			status: 'pending' as const,
			version: 0,
			createdAt: at,
			updatedAt: at,
			expiresAt: at,
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
		};
		const store = createMongoInvitations(db);
		expect(await store.insertInvitation(record)).toBe(true);
		const stored: unknown = await db.collection('invitations').findOne({});
		const { id, ...rest } = record;
		expect(stored).toEqual({ _id: id, ...rest });
		expect(await store.findInvitation('i1')).toEqual(record);
		await db.dropDatabase();
	});

	it('stores a system invitation (invitedBy null) through the validator and reads it back as null', async () => {
		const db = server.client.db('janusInvitationsSystem');
		await syncMongoInvitations(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		const record = {
			id: 'sys1',
			scope: 'org',
			email: 'admin@example.com',
			name: 'Admin',
			role: 'admin',
			locale: null,
			ref: null,
			codeHash: 'hs',
			invitedBy: null,
			status: 'pending' as const,
			version: 0,
			createdAt: at,
			updatedAt: at,
			expiresAt: at,
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
		};
		const store = createMongoInvitations(db);
		expect(await store.insertInvitation(record)).toBe(true);
		const stored: { invitedBy?: unknown } | null = await db
			.collection('invitations')
			.findOne({});
		expect(stored?.invitedBy).toBeNull();
		expect(await store.findInvitation('sys1')).toEqual(record);
		expect(await store.findInvitationByCodeHash('hs')).toEqual(record);
		const page = await store.listScopeInvitations('org', {
			status: null,
			first: 10,
			after: null,
		});
		expect(page.items.map((item) => item.invitedBy)).toEqual([null]);
		await db.dropDatabase();
	});

	it('reads a document stored before the ref existed as ref null, and counts and lists it', async () => {
		const db = server.client.db('janusInvitationsLegacy');
		await syncMongoInvitations(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		await db.collection('invitations').insertOne({
			_id: 'old' as never,
			scope: 'org',
			email: 'a@example.com',
			name: 'A',
			role: 'member',
			locale: null,
			codeHash: 'h',
			invitedBy: 'u1',
			status: 'pending',
			version: 0,
			createdAt: at,
			updatedAt: at,
			expiresAt: at,
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
		});
		const store = createMongoInvitations(db);
		expect((await store.findInvitation('old'))?.ref).toBeNull();
		expect(
			await store.countScopeInvitations?.('org', {
				status: null,
				role: null,
				ref: null,
			}),
		).toBe(1);
		expect(
			await store.countScopeInvitations?.('org', {
				status: null,
				role: null,
				ref: 'x',
			}),
		).toBe(0);
		await db.dropDatabase();
	});
});

describe('a named invitations collection', () => {
	it('syncs and stores on the collection it was given, and nothing on `invitations`', async () => {
		const db = server.client.db('janusInvitationsNamed');
		const reports = await syncMongoInvitations(db, {
			collection: 'orgInvites',
		});
		expect(reports.map((report) => [report.name, report.created])).toEqual([
			['orgInvites', true],
		]);
		const names = (await db.listCollections().toArray()).map((c) => c.name);
		expect(names).toContain('orgInvites');
		expect(names).not.toContain('invitations');

		const indexes = await db.collection('orgInvites').indexes();
		expect(indexes.map((index) => index.name)).toContain('pendingUnique');
		const info = await db
			.listCollections({ name: 'orgInvites' }, { nameOnly: false })
			.toArray();
		expect(
			(info[0] as { options?: { validator?: unknown } }).options?.validator,
		).toBeDefined();

		const at = new Date('2026-09-01T00:00:00.000Z');
		const store = createMongoInvitations(db, { collection: 'orgInvites' });
		expect(
			await store.insertInvitation({
				id: 'i1',
				scope: 'org',
				email: 'a@example.com',
				name: 'A',
				role: 'member',
				locale: null,
				codeHash: 'h',
				invitedBy: 'u1' as never,
				status: 'pending',
				version: 0,
				createdAt: at,
				updatedAt: at,
				expiresAt: at,
				acceptedBy: null,
				acceptedAt: null,
				revokedAt: null,
			}),
		).toBe(true);
		expect(await db.collection('orgInvites').countDocuments()).toBe(1);
		expect(await db.collection('invitations').countDocuments()).toBe(0);
		await db.dropDatabase();
	});

	it('keeps `invitations` as the default, and passes the sync options on', async () => {
		const db = server.client.db('janusInvitationsDefault');
		const reports = await syncMongoInvitations(db, {});
		expect(reports.map((report) => report.name)).toEqual(['invitations']);
		await db.dropDatabase();
	});

	it('refuses an empty or non-string name with a TypeError', () => {
		const db = server.client.db('janusInvitationsRefused');
		for (const collection of ['', 3 as never]) {
			expect(() => createMongoInvitations(db, { collection })).toThrow(
				new TypeError(
					'createMongoInvitations: collection is a non-empty string, the name of the invitations collection',
				),
			);
		}
		expect(() => syncMongoInvitations(db, { collection: '' })).toThrow(
			TypeError,
		);
	});
});

describe('syncMongoInvitations() expiry', () => {
	const expiryOf = async (db: ReturnType<TestServer['client']['db']>) =>
		(await db.collection('invitations').indexes()).find(
			(index) => index.name === 'expiry',
		);

	it('applies a changed grace and keepAccepted on a re-sync', async () => {
		const db = server.client.db('janusInvitationsExpiry');
		await syncMongoInvitations(db);
		const before = await expiryOf(db);
		expect(before?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);
		expect(before?.partialFilterExpression).toBeUndefined();

		await syncMongoInvitations(db, { expiry: { keepAccepted: true } });
		const kept = await expiryOf(db);
		expect(kept?.partialFilterExpression).toEqual({
			status: { $in: ['pending', 'revoked'] },
		});
		expect(kept?.expireAfterSeconds).toBe(30 * 24 * 60 * 60);

		await syncMongoInvitations(db, {
			expiry: { graceDays: 7, keepAccepted: true },
		});
		expect((await expiryOf(db))?.expireAfterSeconds).toBe(604_800);

		const unchanged = await syncMongoInvitations(db, {
			expiry: { graceDays: 7, keepAccepted: true },
		});
		expect(unchanged.flatMap((report) => report.indexes.recreated)).toEqual([]);

		await syncMongoInvitations(db, { expiry: { graceDays: 0 } });
		const back = await expiryOf(db);
		expect(back?.expireAfterSeconds).toBe(0);
		expect(back?.partialFilterExpression).toBeUndefined();
		await db.dropDatabase();
	});

	it('refuses a wrong expiry with a TypeError before any I/O', () => {
		const db = server.client.db('janusInvitationsExpiryBad');
		const refuse = (expiry: unknown, message: string) =>
			expect(() =>
				syncMongoInvitations(db, { expiry: expiry as never }),
			).toThrow(new TypeError(`syncMongoInvitations: ${message}`));
		refuse('7', 'expiry is an object, { graceDays?, keepAccepted? }');
		refuse(null, 'expiry is an object, { graceDays?, keepAccepted? }');
		for (const graceDays of [-1, 1.5, Number.NaN, '7']) {
			refuse(
				{ graceDays },
				'expiry.graceDays is an integer of 0 or more, the days an invitation stays after it lapsed',
			);
		}
		refuse(
			{ keepAccepted: 'yes' },
			'expiry.keepAccepted is a boolean, whether accepted invitations are kept',
		);
	});
});
