import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../test/server';
import { CODE_GRACE_SECONDS, DEVICE_GRACE_SECONDS } from './collections';
import { syncMongoOAuth, syncMongoOAuthPartitioned } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describe('syncMongoOAuth', () => {
	it('creates the ten collections and their indexes, and a second run sends nothing', async () => {
		const db = server.client.db('oauthSync');
		const first = await syncMongoOAuth(db);
		expect(first.map((report) => report.name).sort()).toEqual([
			'oauthAccessTokens',
			'oauthClients',
			'oauthCodes',
			'oauthDeviceAuthorizations',
			'oauthDpopReplay',
			'oauthEndedSessions',
			'oauthGrants',
			'oauthRefreshTokens',
			'oauthRequests',
			'oauthSigningKeys',
		]);

		const again = await syncMongoOAuth(db, { dryRun: true });
		for (const report of again) {
			expect(report.created).toBe(false);
			expect(report.indexes.created ?? []).toEqual([]);
		}
	}, 30_000);

	it('puts the TTL on the refresh chain cap, and a grace on codes', async () => {
		const db = server.client.db('oauthSync');
		await syncMongoOAuth(db);
		const refresh = await db.collection('oauthRefreshTokens').indexes();
		expect(refresh.find((one) => one.name === 'expiry')).toMatchObject({
			key: { absoluteExpiresAt: 1 },
			expireAfterSeconds: 0,
		});
		const codes = await db.collection('oauthCodes').indexes();
		expect(codes.find((one) => one.name === 'expiry')).toMatchObject({
			expireAfterSeconds: CODE_GRACE_SECONDS,
		});
		const replay = await db.collection('oauthDpopReplay').indexes();
		expect(replay.find((one) => one.name === 'expiry')).toMatchObject({
			key: { expiresAt: 1 },
			expireAfterSeconds: 0,
		});
		const grants = await db.collection('oauthGrants').indexes();
		expect(
			grants.find((one) => one.name === 'userClientResourceUnique'),
		).toMatchObject({ unique: true });
		expect(grants.find((one) => one.name === 'bound')).toMatchObject({
			key: { 'bound.type': 1, 'bound.id': 1, _id: 1 },
			partialFilterExpression: { 'bound.type': { $exists: true } },
		});
		for (const name of [
			'oauthGrants',
			'oauthAccessTokens',
			'oauthRefreshTokens',
		]) {
			const found = await db.collection(name).indexes();
			expect(found.find((one) => one.name === 'clientId')).toMatchObject({
				key: { clientId: 1 },
			});
		}
		for (const name of [
			'oauthCodes',
			'oauthDeviceAuthorizations',
			'oauthAccessTokens',
			'oauthRefreshTokens',
		]) {
			const found = await db.collection(name).indexes();
			expect(found.find((one) => one.name === 'sid')).toMatchObject({
				key: { sid: 1 },
				partialFilterExpression: { sid: { $exists: true } },
			});
		}
	}, 30_000);

	it('drops the tombstone of an ended session when it lapses', async () => {
		const db = server.client.db('oauthSync');
		await syncMongoOAuth(db);
		await syncMongoOAuthPartitioned(db);
		for (const name of [
			'oauthEndedSessions',
			'oauthPartitionedEndedSessions',
		]) {
			const found = await db.collection(name).indexes();
			expect(found.find((one) => one.name === 'expiry')).toMatchObject({
				key: { expiresAt: 1 },
				expireAfterSeconds: 0,
			});
		}
	}, 30_000);

	it('keeps device authorizations a day past their expiry, with one user code each', async () => {
		const db = server.client.db('oauthSync');
		await syncMongoOAuth(db);
		const found = await db.collection('oauthDeviceAuthorizations').indexes();
		expect(found.find((one) => one.name === 'expiry')).toMatchObject({
			key: { expiresAt: 1 },
			expireAfterSeconds: DEVICE_GRACE_SECONDS,
		});
		expect(
			found.find((one) => one.name === 'userCodeHashUnique'),
		).toMatchObject({ key: { userCodeHash: 1 }, unique: true });
		expect(found.find((one) => one.name === 'userId')).toMatchObject({
			key: { userId: 1 },
		});
		expect(found.find((one) => one.name === 'clientId')).toMatchObject({
			key: { clientId: 1 },
		});
		expect(found.find((one) => one.name === 'grantId')).toMatchObject({
			key: { grantId: 1 },
			sparse: true,
		});
	}, 30_000);

	it('syncs the unpartitioned DPoP replay collection with the partitioned layout', async () => {
		const db = server.client.db('oauthSyncPartitionedReplay');
		const reports = await syncMongoOAuthPartitioned(db);
		expect(reports.map((report) => report.name)).toContain('oauthDpopReplay');
		const found = await db.collection('oauthDpopReplay').indexes();
		expect(found.find((one) => one.name === 'expiry')).toMatchObject({
			key: { expiresAt: 1 },
			expireAfterSeconds: 0,
		});
	}, 30_000);

	it('indexes the clients by source, behind the partition in the partitioned layout', async () => {
		const db = server.client.db('oauthSyncClients');
		await syncMongoOAuth(db);
		await syncMongoOAuthPartitioned(db);
		const plain = await db.collection('oauthClients').indexes();
		expect(plain.find((one) => one.name === 'source')).toMatchObject({
			key: { source: 1 },
		});
		const partitioned = await db
			.collection('oauthPartitionedClients')
			.indexes();
		expect(partitioned.find((one) => one.name === 'source')).toMatchObject({
			key: { partition: 1, source: 1 },
		});
		for (const name of [
			'oauthPartitionedCodes',
			'oauthPartitionedDeviceAuthorizations',
			'oauthPartitionedAccessTokens',
			'oauthPartitionedRefreshTokens',
		]) {
			const found = await db.collection(name).indexes();
			expect(found.find((one) => one.name === 'sid')).toMatchObject({
				key: { partition: 1, sid: 1 },
			});
		}
	}, 30_000);

	it('prefixes the device indexes with the partition, except the TTL', async () => {
		const db = server.client.db('oauthSyncPartitioned');
		await syncMongoOAuthPartitioned(db);
		const found = await db
			.collection('oauthPartitionedDeviceAuthorizations')
			.indexes();
		expect(
			found.find((one) => one.name === 'userCodeHashUnique'),
		).toMatchObject({ key: { partition: 1, userCodeHash: 1 }, unique: true });
		expect(found.find((one) => one.name === 'userId')).toMatchObject({
			key: { partition: 1, userId: 1 },
		});
		expect(found.find((one) => one.name === 'clientId')).toMatchObject({
			key: { partition: 1, clientId: 1 },
		});
		expect(found.find((one) => one.name === 'grantId')).toMatchObject({
			key: { partition: 1, grantId: 1 },
			sparse: true,
		});
		expect(found.find((one) => one.name === 'expiry')).toMatchObject({
			key: { expiresAt: 1 },
			expireAfterSeconds: DEVICE_GRACE_SECONDS,
		});
	}, 30_000);

	it('puts a TTL on the signing keys publishUntil, to drop retired keys past publication', async () => {
		const db = server.client.db('oauthSync');
		await syncMongoOAuth(db);
		const keys = await db.collection('oauthSigningKeys').indexes();
		expect(keys.find((one) => one.name === 'publishUntilExpiry')).toMatchObject(
			{ key: { publishUntil: 1 }, expireAfterSeconds: 0 },
		);
	}, 30_000);
});
