import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import {
	createMemorySigningKeys,
	type NewSigningKey,
	rotateSigningKeys,
} from '@softistx/janus-oauth';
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

/** A real generated `current` key, made by the core's own rotation step on a memory store. */
async function freshKey(): Promise<NewSigningKey> {
	const memory = createMemorySigningKeys();
	await rotateSigningKeys(memory, step);
	const [key] = await memory.findKeys(now);
	if (key === undefined) throw new Error('no key generated');
	return key as NewSigningKey;
}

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
		await expect(reader.findKeys(now)).rejects.toThrow(
			'signingKeys.findKeys: the store could not answer',
		);
		await expect(reader.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
	});

	it('decrypts only the current key: findCurrentKey ignores a corrupt next key that findKeys cannot read', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'one-decryption',
		});
		await rotateSigningKeys(store, step);
		await rotateSigningKeys(store, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
			every: '90d',
		});
		const before = await store.findCurrentKey(now);
		expect(before?.status).toBe('current');
		await raw().updateOne(
			{ partition: 'one-decryption', status: 'next' },
			{ $set: { sealed: { iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' } } },
		);
		await expect(store.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
		expect(await store.findCurrentKey(now)).toEqual(before);
	});

	it('answers null from findCurrentKey when the partition holds no current key', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'no-current',
		});
		expect(await store.findCurrentKey(now)).toBeNull();
	});

	it('answers findPublicKeys under a wrong master key: public fields only, nothing decrypted', async () => {
		const writer = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'public',
		});
		await rotateSigningKeys(writer, step);
		const reader = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'public',
		});
		const keys = await reader.findPublicKeys(now);
		expect(keys.length).toBeGreaterThan(0);
		expect(JSON.stringify(keys)).not.toContain('"d":');
		expect(keys.map((key) => key.kid)).toEqual(
			(await writer.findKeys(now)).map((key) => key.kid),
		);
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

	it('keeps ids apart across partitions that share a slash', async () => {
		const encryptionKey = masterKey();
		const one = createMongoSigningKeys(db, {
			encryptionKey,
			partition: 'slash/b',
		});
		const two = createMongoSigningKeys(db, {
			encryptionKey,
			partition: 'slash',
		});
		const key = await freshKey();
		expect(await one.insertKey({ ...key, kid: 'c' })).toBe(true);
		expect(await two.insertKey({ ...key, kid: 'b/c' })).toBe(true);
	});

	it('promotes once under a double promote, and never holds two current keys', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'race1',
		});
		await rotateSigningKeys(store, step);
		await rotateSigningKeys(store, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
		});
		const later = new Date(now.getTime() + 91 * 86_400_000);
		const next = (await store.findKeys(later)).find((k) => k.status === 'next');
		if (next === undefined) throw new Error('no next key');
		const until = new Date(later.getTime() + 3_600_000);
		const results = await Promise.all([
			store.promote(next.kid, later, until),
			store.promote(next.kid, later, until),
		]);
		expect(results.filter(Boolean)).toHaveLength(1);
		const keys = await store.findKeys(later);
		expect(keys.filter((k) => k.status === 'current')).toHaveLength(1);
	});

	it('never holds two current keys when promote races retire', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'race2',
		});
		await rotateSigningKeys(store, step);
		await rotateSigningKeys(store, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
		});
		const later = new Date(now.getTime() + 91 * 86_400_000);
		const next = (await store.findKeys(later)).find((k) => k.status === 'next');
		if (next === undefined) throw new Error('no next key');
		const until = new Date(later.getTime() + 3_600_000);
		await Promise.all([
			store.promote(next.kid, later, until),
			store.retire(next.kid, later, until),
		]);
		const keys = await store.findKeys(later);
		expect(keys.filter((k) => k.status === 'current').length).toBeLessThan(2);
		expect(keys.filter((k) => k.status === 'next').length).toBeLessThan(2);
	});

	it('stores only the public members of a public JWK', async () => {
		const store = createMongoSigningKeys(db, {
			encryptionKey: masterKey(),
			partition: 'leak',
		});
		const key = await freshKey();
		await store.insertKey({
			...key,
			publicJwk: { ...key.publicJwk, d: key.privateJwk.d } as never,
		});
		const [doc] = await raw().find({ partition: 'leak' }).toArray();
		expect(doc?.publicJwk).not.toHaveProperty('d');
		expect(JSON.stringify(doc)).not.toContain(key.privateJwk.d);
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
