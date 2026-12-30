import { afterAll, beforeAll, expect } from 'bun:test';
import type { OAuthStore } from '@softistx/janus-oauth';
import { describeOAuthStores } from '@softistx/janus-oauth/conformance';
import { COMMAND_OF, runner } from '../test/conformance';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuthPartitioned } from './index';

/**
 * The shared suite on two partitions of one database. Each case runs the
 * suite on partition `under-test` while the partition `neighbour` receives
 * every call first, with the same ids and the same hashes: a key, an index
 * or a filter that ignored the partition would show as a replayed code, a
 * count that doubled or a grant that was somebody else's. The neighbour's own
 * answers, and its outage errors, are not looked at.
 */

type Call = (...args: unknown[]) => Promise<unknown>;

function mirrored(store: OAuthStore, neighbour: OAuthStore): OAuthStore {
	const calls = new Map<string, Call>(
		Object.entries(store) as [string, Call][],
	);
	const echoes = neighbour as unknown as Record<string, Call>;
	const wrapped = [...calls].map(([name, call]) => [
		name,
		async (...args: unknown[]) => {
			await echoes[name]?.(...args).catch(() => undefined);
			return call(...args);
		},
	]);
	return Object.fromEntries(wrapped) as unknown as OAuthStore;
}

let server: TestServer;
let opened = 0;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

for (const [partition, other] of [
	['issuer-a', 'issuer-b'],
	['issuer-b', 'issuer-a'],
] as const) {
	describeOAuthStores({
		name: `@softistx/janus-oauth-mongo, partition ${partition} beside ${other}`,
		runner,
		harness: {
			async open() {
				opened += 1;
				const db = server.client.db(`oauthPartitionCase${opened}`);
				await syncMongoOAuthPartitioned(db);
				const store = mirrored(
					createMongoOAuth(db, { partition }),
					createMongoOAuth(db, { partition: other }),
				);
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
}
