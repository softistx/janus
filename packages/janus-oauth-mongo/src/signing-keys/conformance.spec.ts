import { afterAll, beforeAll, describe, it } from 'bun:test';
import type { ConformanceRunner } from '@softistx/janus/conformance';
import {
	describeSigningKeyStores,
	type SigningKeyStoreMethod,
} from '@softistx/janus-oauth/conformance';
import { startMongo, type TestServer } from '../../test/server';
import { syncMongoOAuth } from '../sync';
import { createMongoSigningKeys } from './index';

/** The shared signing-key suite against a real mongod, outages included (code 91, as `../conformance.spec.ts`). */
const COMMAND_OF: Record<SigningKeyStoreMethod, readonly string[]> = {
	findKeys: ['find'],
	findCurrentKey: ['find'],
	findPublicKeys: ['find'],
	insertKey: ['insert'],
	promote: ['find'],
	retire: ['update'],
};

const CASE_TIMEOUT_MS = 30_000;

const runner: ConformanceRunner = {
	describe,
	it: Object.assign(
		(name: string, body: () => Promise<void>) =>
			it(name, body, CASE_TIMEOUT_MS),
		{ skip: it.skip },
	),
};

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describeSigningKeyStores({
	name: '@softistx/janus-oauth-mongo',
	runner,
	faults: true,
	harness: {
		async open() {
			opened += 1;
			const db = server.client.db(`oauthKeysCase${opened}`);
			await syncMongoOAuth(db);
			return {
				store: createMongoSigningKeys(db, {
					encryptionKey: new Uint8Array(32).fill(7),
				}),
				faults: {
					async fail(method) {
						await server.failAlways(COMMAND_OF[method], 91);
					},
				},
				close: async () => {
					await server.clearFailures();
					await db.dropDatabase();
				},
			};
		},
	},
});
