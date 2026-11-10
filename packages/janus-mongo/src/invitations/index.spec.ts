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
});
