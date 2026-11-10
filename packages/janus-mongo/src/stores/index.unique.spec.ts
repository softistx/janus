import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import { startMongo, type TestServer } from '../../test/server';
import { createMongoStores, syncMongoStores } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

const at = new Date('2026-01-01T00:00:00.000Z');

describe('createMongoStores(), unique keys and counters', () => {
	it('keeps a social account unique by its pair, case-sensitively, with the unique index', async () => {
		const db = server.client.db('janusSocialLinkIndex');
		await syncMongoStores(db);
		const indexes = await db.collection('socialLinks').indexes();

		expect(
			indexes.find((index) => index.name === 'providerAccount'),
		).toMatchObject({ key: { provider: 1, accountId: 1 }, unique: true });
		await db.dropDatabase();
	});

	it('keeps a credential unique by its id, case-sensitively, and lists a user by index', async () => {
		const db = server.client.db('janusPasskeyIndex');
		await syncMongoStores(db);
		const indexes = await db.collection('passkeys').indexes();

		expect(
			indexes.find((index) => index.name === 'credentialIdUnique'),
		).toMatchObject({ key: { credentialId: 1 }, unique: true });
		expect(indexes.find((index) => index.name === 'userId')).toMatchObject({
			key: { userId: 1 },
		});
		await db.dropDatabase();
	});

	it('keeps a signature counter above 2^31 - 1, as an unsigned 32-bit one can be', async () => {
		const db = server.client.db('janusPasskeyCounter');
		await syncMongoStores(db);
		const { passkeys } = createMongoStores(db);

		const stored = await passkeys?.insertPasskey({
			credentialId: 'big-counter',
			userId: mintId(),
			publicKey: 'pk',
			counter: 4_294_967_295,
			transports: ['usb'],
			aaguid: '00000000-0000-0000-0000-000000000000',
			backupEligible: false,
			backedUp: false,
			name: 'key',
			createdAt: at,
			lastUsedAt: null,
		});

		expect(stored?.counter).toBe(4_294_967_295);
		await db.dropDatabase();
	});

	it('records a use from counter 5 up to 2^32 - 1, then accepts the next from there', async () => {
		const db = server.client.db('janusPasskeyMax');
		await syncMongoStores(db);
		const { passkeys } = createMongoStores(db);
		const userId = mintId();
		const use = (counter: number) => ({
			counter,
			backedUp: false,
			lastUsedAt: at,
		});

		await passkeys?.insertPasskey({
			credentialId: 'max-counter',
			userId,
			publicKey: 'pk',
			counter: 5,
			transports: ['usb'],
			aaguid: '00000000-0000-0000-0000-000000000000',
			backupEligible: false,
			backedUp: false,
			name: 'key',
			createdAt: at,
			lastUsedAt: null,
		});
		await passkeys?.recordPasskeyUse(
			userId,
			'max-counter',
			use(4_294_967_295),
			5,
		);

		expect((await passkeys?.findPasskey('max-counter'))?.counter).toBe(
			4_294_967_295,
		);
		expect(
			await passkeys?.recordPasskeyUse(
				userId,
				'max-counter',
				use(4_294_967_295),
				4_294_967_295,
			),
		).not.toBeNull();
		await db.dropDatabase();
	});
});
