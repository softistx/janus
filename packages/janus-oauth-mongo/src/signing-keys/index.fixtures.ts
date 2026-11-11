import { afterAll, beforeAll } from 'bun:test';
import type { Collection, Db } from 'mongodb';
import { startMongo, type TestServer } from '../../test/server';
import { syncMongoOAuth } from '../sync';
import type { SigningKeyDocument } from './records';

export const masterKey = () => crypto.getRandomValues(new Uint8Array(32));
export const now = new Date('2026-11-10T12:00:00Z');
export const step = { now, lead: '1h', retireAfter: '1h' } as const;

/** One mongod and one synced database per spec file; `db` and `raw()` are ready once the hooks ran. */
export function useSigningKeysDb(name: string): {
	readonly db: Db;
	raw(): Collection<SigningKeyDocument>;
} {
	let server: TestServer;
	let db: Db;
	beforeAll(async () => {
		server = await startMongo();
		db = server.client.db(name);
		await syncMongoOAuth(db);
	}, 120_000);
	afterAll(async () => {
		await server.stop();
	}, 30_000);
	return {
		get db() {
			return db;
		},
		raw: () => db.collection<SigningKeyDocument>('oauthSigningKeys'),
	};
}
