import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { rotateSigningKeys } from '@softistx/janus-oauth';
import type { Db } from 'mongodb';
import { startMongo, type TestServer } from '../../test/server';
import { syncMongoOAuth } from '../sync';
import { createMongoSigningKeys } from './index';
import type { SigningKeyDocument } from './records';

const PRIVATE_MEMBERS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k'];
const masterKey = () => crypto.getRandomValues(new Uint8Array(32));
const now = new Date('2026-11-10T12:00:00Z');
const step = { now, lead: '1h', retireAfter: '1h' } as const;

const raw = () => db.collection<SigningKeyDocument>('oauthSigningKeys');

let server: TestServer;
let db: Db;

beforeAll(async () => {
	server = await startMongo();
	db = server.client.db('oauthKeysSpec');
	await syncMongoOAuth(db);
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describe('createMongoSigningKeys', () => {
	it('stores no private JWK member in the clear, and reads the key back', async () => {
		const encryptionKey = masterKey();
		const store = createMongoSigningKeys(db, {
			encryptionKey,
			partition: 'plain',
		});
		await rotateSigningKeys(store, step);
		const docs = await raw().find({ partition: 'plain' }).toArray();
		expect(docs).toHaveLength(1);
		const text = JSON.stringify(docs);
		for (const member of PRIVATE_MEMBERS) {
			expect(text).not.toContain(`"${member}":`);
		}
		const [doc] = docs;
		expect(doc?.publicJwk).toBeDefined();
		expect(Buffer.from(doc?.sealed.iv ?? '', 'base64url')).toHaveLength(12);
		const [key] = await store.findKeys(now);
		expect(typeof key?.privateJwk.d).toBe('string');
		expect(text).not.toContain(key?.privateJwk.d as string);
	});

	it('uses a fresh IV per record', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'iv',
		});
		await rotateSigningKeys(store, step);
		await rotateSigningKeys(store, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
			every: '90d',
		});
		const docs = await raw().find({ partition: 'iv' }).toArray();
		expect(docs).toHaveLength(2);
		expect(docs[0]?.sealed.iv).not.toBe(docs[1]?.sealed.iv);
	});

	it('fails with StoreFailure under a wrong master key, never an empty list', async () => {
		const writer = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'wrong',
		});
		await rotateSigningKeys(writer, step);
		const reader = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'wrong',
		});
		await expect(reader.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
	});

	it('keeps partitions apart', async () => {
		const encryptionKey = masterKey();
		const a = createMongoSigningKeys(db, { encryptionKey, partition: 'a' });
		const b = createMongoSigningKeys(db, { encryptionKey, partition: 'b' });
		await rotateSigningKeys(a, step);
		expect(await b.findKeys(now)).toEqual([]);
		await rotateSigningKeys(b, step);
		expect((await a.findKeys(now))[0]?.kid).not.toBe(
			(await b.findKeys(now))[0]?.kid,
		);
	});

	it('rejects a ciphertext copied to another partition (bound as additional data)', async () => {
		const encryptionKey = masterKey();
		const a = createMongoSigningKeys(db, { encryptionKey, partition: 'src' });
		await rotateSigningKeys(a, step);
		const coll = raw();
		const doc = await coll.findOne({ partition: 'src' });
		if (doc === null) throw new Error('no document');
		await coll.insertOne({
			...doc,
			_id: `moved/${doc.kid}`,
			partition: 'moved',
		} as never);
		const moved = createMongoSigningKeys(db, {
			encryptionKey,
			partition: 'moved',
		});
		await expect(moved.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
	});

	it('validates the master key at construction', () => {
		for (const bad of [
			undefined,
			'a'.repeat(32),
			new Uint8Array(16),
			new Uint8Array(33),
		]) {
			expect(() =>
				createMongoSigningKeys(db, { encryptionKey: bad as never }),
			).toThrow(TypeError);
		}
		expect(() =>
			createMongoSigningKeys(db, {
				encryptionKey: masterKey(),
				partition: '',
			}),
		).toThrow(TypeError);
		expect(() =>
			createMongoSigningKeys(undefined as never, {
				encryptionKey: masterKey(),
			}),
		).toThrow(TypeError);
	});
});
