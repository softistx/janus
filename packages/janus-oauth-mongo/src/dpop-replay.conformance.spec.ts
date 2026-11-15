import { afterAll, beforeAll } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { describeDPoPReplayCaches } from '@softistx/janus-oauth/conformance';
import { runner } from '../test/conformance';
import { startMongo, type TestServer } from '../test/server';
import { createMongoDPoPReplayCache, syncMongoOAuth } from './index';

/** The shared DPoP replay-cache suite against a real mongod, outages included (the fault is the server's). */
let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

describeDPoPReplayCaches({
	name: '@softistx/janus-oauth-mongo',
	runner,
	faults: true,
	harness: {
		async open() {
			opened += 1;
			const db = server.client.db(`oauthDpopCase${opened}`);
			await syncMongoOAuth(db);
			const clock = fixedClock(Date.UTC(2026, 0, 1));
			return {
				cache: createMongoDPoPReplayCache(db, { clock }),
				now: () => clock.now(),
				advance: async (ms) => clock.advance(ms),
				faults: {
					async fail() {
						await server.failAlways(['update'], 91);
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
