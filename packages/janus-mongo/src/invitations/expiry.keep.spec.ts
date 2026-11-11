import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../../test/server';
import { syncMongoInvitations } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

const GRACE = 30 * 24 * 60 * 60;

describe('syncMongoInvitations() expiry: what is kept', () => {
	const expiryOf = async (db: ReturnType<TestServer['client']['db']>) =>
		(await db.collection('invitations').indexes()).find(
			(index) => index.name === 'expiry',
		);

	it('keepRevoked keeps revoked and lapsed pending invitations, and drops the accepted', async () => {
		const db = server.client.db('janusInvitationsKeepRevoked');
		await syncMongoInvitations(db);

		await syncMongoInvitations(db, { expiry: { keepRevoked: true } });
		const kept = await expiryOf(db);

		expect(kept?.partialFilterExpression).toEqual({
			status: { $in: ['accepted'] },
		});
		expect(kept?.expireAfterSeconds).toBe(GRACE);
		await db.dropDatabase();
	});

	it('both options together drop nothing: the filter lists no status', async () => {
		const db = server.client.db('janusInvitationsKeepAll');
		await syncMongoInvitations(db);

		await syncMongoInvitations(db, {
			expiry: { keepAccepted: true, keepRevoked: true },
		});
		const kept = await expiryOf(db);

		expect(kept?.partialFilterExpression).toEqual({ status: { $in: [] } });
		const unchanged = await syncMongoInvitations(db, {
			expiry: { keepAccepted: true, keepRevoked: true },
		});
		expect(unchanged.flatMap((report) => report.indexes.recreated)).toEqual([]);
		await db.dropDatabase();
	});

	it('keepRevoked: false is the default, and turning it back off recreates the index without a filter', async () => {
		const db = server.client.db('janusInvitationsKeepOff');
		await syncMongoInvitations(db, { expiry: { keepRevoked: true } });

		await syncMongoInvitations(db, { expiry: { keepRevoked: false } });

		expect((await expiryOf(db))?.partialFilterExpression).toBeUndefined();
		await db.dropDatabase();
	});

	it('refuses a keepRevoked that is no boolean with a TypeError before any I/O', () => {
		const db = server.client.db('janusInvitationsKeepBad');

		expect(() =>
			syncMongoInvitations(db, { expiry: { keepRevoked: 'yes' as never } }),
		).toThrow(
			new TypeError(
				'syncMongoInvitations: expiry.keepRevoked is a boolean, whether revoked and lapsed pending invitations are kept',
			),
		);
	});
});
