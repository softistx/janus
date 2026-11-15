import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fixedClock, StoreFailure } from '@softistx/janus';
import { replayKey } from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoDPoPReplayCache,
	type oauthDpopReplay,
	syncMongoOAuth,
} from './index';

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

/** A synced database of its own, and a cache on a clock the spec moves. */
async function open() {
	opened += 1;
	const db = server.client.db(`oauthDpopReplaySpec${opened}`);
	await syncMongoOAuth(db);
	const clock = fixedClock(Date.UTC(2026, 0, 1));
	return { db, clock, cache: createMongoDPoPReplayCache(db, { clock }) };
}

const MINUTE = 60_000;

describe('createMongoDPoPReplayCache', () => {
	it('spends a key once and refuses its replay', async () => {
		const { cache, clock } = await open();
		const key = replayKey('jkt', 'jti');
		const expiresAt = new Date(clock.now().getTime() + MINUTE);
		expect(await cache.spend(key, expiresAt)).toBe(true);
		expect(await cache.spend(key, expiresAt)).toBe(false);
	}, 30_000);

	it('stores the key under _id with its expiry', async () => {
		const { db, cache, clock } = await open();
		const expiresAt = new Date(clock.now().getTime() + MINUTE);
		await cache.spend('stored', expiresAt);
		const document = await db
			.collection<DocumentOf<typeof oauthDpopReplay>>('oauthDpopReplay')
			.findOne({ _id: 'stored' });
		expect(document).toEqual({ _id: 'stored', expiresAt });
	}, 30_000);

	it('lets exactly one of several simultaneous spends win', async () => {
		const { cache, clock } = await open();
		const expiresAt = new Date(clock.now().getTime() + MINUTE);
		const results = await Promise.all(
			Array.from({ length: 16 }, () => cache.spend('race', expiresAt)),
		);
		expect(results.filter(Boolean)).toHaveLength(1);
	}, 30_000);

	it('counts a lapsed document the TTL monitor has not dropped as unused', async () => {
		const { db, cache, clock } = await open();
		const expiresAt = new Date(clock.now().getTime() + MINUTE);
		expect(await cache.spend('lapsed', expiresAt)).toBe(true);
		clock.advance(2 * MINUTE);
		// Still in the collection: only the clock moved, no monitor ran.
		expect(
			await db
				.collection<DocumentOf<typeof oauthDpopReplay>>('oauthDpopReplay')
				.countDocuments({ _id: 'lapsed' }),
		).toBe(1);
		const again = new Date(clock.now().getTime() + MINUTE);
		expect(await cache.spend('lapsed', again)).toBe(true);
		expect(await cache.spend('lapsed', again)).toBe(false);
	}, 30_000);

	it('lets exactly one of several simultaneous spends of a lapsed key win', async () => {
		const { cache, clock } = await open();
		await cache.spend('lapsedRace', new Date(clock.now().getTime() + MINUTE));
		clock.advance(2 * MINUTE);
		const again = new Date(clock.now().getTime() + MINUTE);
		const results = await Promise.all(
			Array.from({ length: 16 }, () => cache.spend('lapsedRace', again)),
		);
		expect(results.filter(Boolean)).toHaveLength(1);
	}, 30_000);

	it('answers StoreFailure, never a boolean, when the server fails', async () => {
		const { cache, clock } = await open();
		await server.failAlways(['update'], 91);
		try {
			const error = await cache
				.spend('down', new Date(clock.now().getTime() + MINUTE))
				.catch((caught: unknown) => caught);
			expect(error).toBeInstanceOf(StoreFailure);
		} finally {
			await server.clearFailures();
		}
	}, 30_000);

	it('refuses a missing database at wiring', () => {
		expect(() =>
			createMongoDPoPReplayCache(undefined as unknown as never),
		).toThrow(TypeError);
	});

	it('reports the type of a bad database, never its value', () => {
		const uri = 'mongodb://user:secret@host/db';
		let message = '';
		try {
			createMongoDPoPReplayCache(uri as unknown as never);
		} catch (caught) {
			message = (caught as Error).message;
		}
		expect(message).toContain('(got string)');
		expect(message).not.toContain('secret');
	});
});
