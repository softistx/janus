import { afterAll, beforeAll, describe, it } from 'bun:test';
import type { ConformanceRunner } from '@softistx/janus/conformance';
import {
	describeOAuthStores,
	type OAuthStoreMethod,
} from '@softistx/janus-oauth/conformance';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuth } from './index';

/**
 * The shared suite against a real mongod, outages included.
 *
 * **The faults are the server's**, not a wrapper around the adapter: a
 * `failCommand` fail point makes mongod itself refuse the command the method
 * sends. Code 91, `ShutdownInProgress`, is a network-class error the driver
 * retries once and then surfaces, which is what a primary going away looks
 * like.
 */
const COMMAND_OF: Record<OAuthStoreMethod, readonly string[]> = {
	upsertClient: ['update'],
	findClient: ['find'],
	deleteClient: ['delete'],
	insertAuthorizationRequest: ['insert'],
	findAuthorizationRequest: ['find'],
	consumeAuthorizationRequest: ['findAndModify'],
	insertOAuthCode: ['insert'],
	consumeOAuthCode: ['findAndModify'],
	upsertGrant: ['findAndModify'],
	findGrant: ['find'],
	findUserGrant: ['find'],
	listUserGrants: ['find'],
	revokeGrant: ['update'],
	revokeUserGrants: ['update'],
	revokeGrantsByResource: ['update'],
	deleteUserGrants: ['delete'],
	insertAccessToken: ['insert'],
	findAccessToken: ['find'],
	revokeAccessToken: ['update'],
	insertRefreshToken: ['insert'],
	findRefreshToken: ['find'],
	revokeRefreshToken: ['update'],
	rotateRefreshToken: ['findAndModify'],
};

// Index creation, then dropDatabase, count against the case's own timeout.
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

			return {
				store: createMongoOAuth(db),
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
