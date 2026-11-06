import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import { getCollection } from '@softistx/mongo';
import { startMongo, type TestServer } from '../../test/server';
import {
	tokens as tokensCollection,
	users as usersCollection,
} from '../collections';
import { createMongoStores, syncMongoStores } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 30_000);

const at = new Date('2026-01-01T00:00:00.000Z');

describe('createMongoStores(), beyond the port suite', () => {
	it('reads documents written before 0.3 as no second factor, no avatar, no code and no attempts', async () => {
		const db = server.client.db('janusLegacy');
		await syncMongoStores(db);
		const { users, tokens } = createMongoStores(db);

		const user = await users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: { email: 'ada@example.test' },
			logins: ['ada@example.test'],
			password: null,
			secondFactor: null,
			avatar: null,
			emailVerifiedAt: null,
			version: 0,
			createdAt: at,
			updatedAt: at,
		});
		await tokens.insertToken({
			tokenHash: 'legacy',
			kind: 'resetPassword',
			userId: user.id,
			address: 'ada@example.test',
			codeHash: null,
			attempts: 0,
			expiresAt: new Date('2099-01-01T00:00:00.000Z'),
			spentAt: null,
			createdAt: at,
		});
		// What a document written by 0.2 holds: none of the fields 0.3 added.
		const unset = await Promise.all([
			getCollection(db, usersCollection).raw.updateOne(
				{ _id: user.id },
				{ $unset: { secondFactor: '', avatar: '' } },
			),
			getCollection(db, tokensCollection).raw.updateOne(
				{ _id: 'legacy' },
				{ $unset: { codeHash: '', attempts: '' } },
			),
		]);
		expect(unset.map((outcome) => outcome.modifiedCount)).toEqual([1, 1]);

		expect(await users.findUser(user.id)).toMatchObject({
			secondFactor: null,
			avatar: null,
		});
		// A write to such a document passes the validator: no field is required.
		const later = new Date('2026-02-01T00:00:00.000Z');
		expect(
			await users.updateUser(user.id, { active: false, updatedAt: later }, 0),
		).toMatchObject({ active: false, avatar: null, version: 1 });
		expect(await tokens.countAttempt('legacy', 'resetPassword')).toMatchObject({
			codeHash: null,
			attempts: 1,
		});
		await db.dropDatabase();
	});

	it('reads a second factor written before 0.5 as one with no recovery codes', async () => {
		const db = server.client.db('janusLegacyCodes');
		await syncMongoStores(db);
		const { users } = createMongoStores(db);
		const secondFactor = {
			method: 'totp',
			secret: 'v1.k.aXY.Y2lwaGVydGV4dA',
			confirmedAt: at,
			lastStep: 59_000_000,
			recoveryCodes: ['v1.k.aGFzaA'],
		} as const;
		const user = await users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: { email: 'ada@example.test' },
			logins: ['ada@example.test'],
			password: null,
			secondFactor,
			avatar: null,
			emailVerifiedAt: null,
			version: 0,
			createdAt: at,
			updatedAt: at,
		});
		// What a document written by 0.4 holds: a factor with no codes field.
		const unset = await getCollection(db, usersCollection).raw.updateOne(
			{ _id: user.id },
			{ $unset: { 'secondFactor.recoveryCodes': '' } },
		);
		expect(unset.modifiedCount).toBe(1);

		expect((await users.findUser(user.id))?.secondFactor).toEqual({
			...secondFactor,
			recoveryCodes: [],
		});
		await db.dropDatabase();
	});

	it('inserts a user with no avatar under a validator from before 0.10', async () => {
		const db = server.client.db('janusPreAvatarValidator');
		await syncMongoStores(db);
		const [listed] = await db
			.listCollections({ name: usersCollection.name }, { nameOnly: false })
			.toArray();
		const validator = structuredClone(listed?.options?.['validator']);
		// The validator 0.9 synced: no `avatar` among the properties.
		delete validator.$jsonSchema.properties.avatar;
		await db.command({ collMod: usersCollection.name, validator });
		const { users } = createMongoStores(db);

		const user = await users.insertUser({
			id: mintId(),
			type: 'user',
			schemaVersion: '1',
			active: true,
			fields: { email: 'ada@example.test' },
			logins: ['ada@example.test'],
			password: null,
			secondFactor: null,
			avatar: null,
			emailVerifiedAt: null,
			version: 0,
			createdAt: at,
			updatedAt: at,
		});

		expect(await users.findUser(user.id)).toMatchObject({ avatar: null });
		await db.dropDatabase();
	});

	it('refuses a socialFlow token under a tokens validator from before the kind, until the collection is synced again', async () => {
		const db = server.client.db('janusPreSocialFlowValidator');
		await syncMongoStores(db);
		const [listed] = await db
			.listCollections({ name: tokensCollection.name }, { nameOnly: false })
			.toArray();
		const validator = structuredClone(listed?.options?.['validator']);
		// The validator the release before this one synced: no `socialFlow` kind.
		const kind = validator.$jsonSchema.properties.kind;
		kind.enum = kind.enum.filter((name: string) => name !== 'socialFlow');
		await db.command({ collMod: tokensCollection.name, validator });
		const { tokens } = createMongoStores(db);
		const flow = {
			tokenHash: 'flow',
			kind: 'socialFlow' as const,
			userId: mintId(),
			address: '',
			codeHash: 'c'.repeat(64),
			attempts: 0,
			expiresAt: new Date('2099-01-01T00:00:00.000Z'),
			spentAt: null,
			createdAt: at,
		};

		await expect(tokens.insertToken(flow)).rejects.toMatchObject({
			code: 'STORE_FAILED',
		});

		await syncMongoStores(db);
		await tokens.insertToken(flow);
		expect((await tokens.consumeToken('flow', 'socialFlow', at))?.kind).toBe(
			'socialFlow',
		);
		await db.dropDatabase();
	});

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
