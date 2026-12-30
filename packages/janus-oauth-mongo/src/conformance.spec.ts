import { afterAll, beforeAll, expect } from 'bun:test';
import { describeOAuthStores } from '@softistx/janus-oauth/conformance';
import { COMMAND_OF, runner } from '../test/conformance';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuth } from './index';

/** The shared suite against a real mongod, outages included (the faults are the server's: `test/conformance.ts`). */
let server: TestServer;
let opened = 0;

// A cold runner downloads mongod here, which no 5-second hook timeout allows.
beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describeOAuthStores({
	name: '@softistx/janus-oauth-mongo',
	runner,
	harness: {
		async open() {
			// A database per case: nothing one case writes is seen by the next.
			opened += 1;
			const db = server.client.db(`oauthCase${opened}`);
			await syncMongoOAuth(db);

			const store = createMongoOAuth(db);
			expect(typeof store.listGrantsBySid).toBe('function');
			// Without them the suite's session cases would pass by doing nothing.
			expect(typeof store.revokeSession).toBe('function');
			expect(typeof store.isSessionRevoked).toBe('function');
			return {
				store,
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
