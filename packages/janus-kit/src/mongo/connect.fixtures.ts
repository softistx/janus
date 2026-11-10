import { afterAll, beforeAll } from 'bun:test';
import {
	janus,
	mintId,
	type PasskeyRecord,
	scryptHasher,
} from '@softistx/janus';
import { syncMongoAdapter } from '@softistx/janus-mongo';
import { closeMongo } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { startMongo, type TestServer } from '../../test/mongo';
import type { defineConfig } from './config';

// What the connect.*.spec.ts files share: a replica set of each file's own,
// a database per case in it, and the auth every kit is wired with.

export interface MongoPerFile {
	/** A database of its own per case, synced unless asked otherwise. */
	database(synced?: boolean): Promise<Db>;
	/** The replica set's URL, naming `name` as its database. */
	urlOf(name: string): string;
}

let databases = 0;

/**
 * Starts a real MongoDB before the calling spec file's cases and stops it
 * after them, closing what `@softistx/mongo` opened first: one server per file,
 * as `test/mongo.ts` has it.
 */
export function mongoPerFile(): MongoPerFile {
	let server: TestServer | undefined;
	const started = () => {
		if (server === undefined) throw new Error('MongoDB is not running');
		return server;
	};

	beforeAll(async () => {
		server = await startMongo();
	}, 300_000);

	// Stopping mongod and reaping dangling processes outlasts bun's 5 s hook
	// default on a loaded machine.
	afterAll(async () => {
		await closeMongo();
		await server?.stop();
		server = undefined;
	}, 120_000);

	return {
		async database(synced = true) {
			databases += 1;
			const db = started().client.db(`kit${databases}`);
			if (synced) await syncMongoAdapter(db);
			return db;
		},
		urlOf(name) {
			const { hosts, replicaSet } = started().client.options;
			return `mongodb://${hosts.map(String).join(',')}/${name}?replicaSet=${replicaSet}`;
		},
	};
}

const user = z.object({ email: z.email() });
const hasher = scryptHasher({ cost: 10 });
export const auth = (
	adapters: Parameters<Parameters<typeof defineConfig>[0]['auth']>[0],
) => janus({ user, password: { login: 'email' }, hasher, ...adapters });

/** A passkey the wiring specs write through the store `connectKit` built. */
export const passkey = (): PasskeyRecord => ({
	credentialId: 'cred-1',
	userId: mintId(),
	publicKey: 'pk',
	counter: 0,
	transports: ['usb'],
	aaguid: '00000000-0000-0000-0000-000000000000',
	backupEligible: false,
	backedUp: false,
	name: 'key',
	createdAt: new Date(),
	lastUsedAt: null,
});
