import { afterAll, beforeAll, describe, it } from 'bun:test';
import type {
	ConformanceRunner,
	StoreFaults,
} from '@softistx/janus/conformance';
import {
	describeApiKeyStores,
	describeInvitationStores,
	describeJanusStores,
	describeRelationStores,
} from '@softistx/janus/conformance';
import { startMongo, type TestServer } from '../test/server';
import { createMongoApiKeys, syncMongoApiKeys } from './api-keys';
import {
	createMongoInvitations,
	syncMongoInvitations,
	syncMongoInvitationsPartitioned,
} from './invitations';
import { createMongoRelations, syncMongoRelations } from './relations';
import {
	createMongoStores,
	syncMongoStores,
	syncMongoStoresPartitioned,
} from './stores';

/**
 * The whole suite against a real mongod, outages included.
 *
 * **The faults are the server's**, not a wrapper around the adapter: a
 * `failCommand` fail point makes mongod itself refuse the command the method
 * sends, so what is proven is what the adapter does with a real driver error.
 * Code 91, `ShutdownInProgress`, measured in nxgt-data: it is a network-class
 * error the driver retries once and then surfaces, which is what a primary
 * going away looks like. Codes 2, 9, 14 and 40647 are the caller's input and
 * never retried, so they cannot stand for a transient outage.
 */
const COMMAND_OF: Record<string, readonly string[]> = {
	findUser: ['find'],
	findUsers: ['find'],
	findUserByLogin: ['find'],
	listUsers: ['find'],
	countUsers: ['count', 'aggregate'],
	findSessionByTokenHash: ['find'],
	extendSession: ['findAndModify'],
	reauthenticateSession: ['findAndModify'],
	revokeSession: ['update'],
	revokeUserSessions: ['update'],
	consumeToken: ['findAndModify'],
	countAttempt: ['findAndModify', 'find'],
	findToken: ['find'],
	deleteUser: ['delete'],
	deleteUserSessions: ['delete'],
	spendUserTokens: ['update'],
	deleteUserTokens: ['delete'],
	insertSocialLink: ['update'],
	findSocialLink: ['find'],
	listUserSocialLinks: ['find'],
	deleteSocialLink: ['delete'],
	deleteUserSocialLinks: ['delete'],
	insertPasskey: ['update'],
	findPasskey: ['find'],
	listUserPasskeys: ['find'],
	recordPasskeyUse: ['findAndModify'],
	renamePasskey: ['update'],
	deletePasskey: ['delete'],
	deleteUserPasskeys: ['delete'],
};

// The kit opens and closes the stores inside each case (index creation, then
// dropDatabase), so under load they count against the case's own timeout.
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

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

/** The unpartitioned layout, then the partitioned one: the same suite must pass on both. */
const LAYOUTS = [
	{ label: '', partition: undefined },
	{ label: ' (partition)', partition: 'tenant-a' },
] as const;

for (const { label, partition } of LAYOUTS) {
	const scoped = partition === undefined ? {} : { partition };

	describeJanusStores({
		name: `@softistx/janus-mongo${label}`,
		runner,
		harness: {
			async open() {
				// A database per case: nothing one case writes is seen by the next.
				opened += 1;
				const db = server.client.db(`janusCase${opened}`);
				await (partition === undefined
					? syncMongoStores(db)
					: syncMongoStoresPartitioned(db));

				const faults: StoreFaults = {
					async fail(_slot, method) {
						const commands = COMMAND_OF[method];
						if (commands === undefined) {
							throw new TypeError(`no command is failed for ${method}`);
						}
						await server.failAlways(commands, 91);
					},
				};

				return {
					stores: createMongoStores(db, scoped),
					faults,
					close: async () => {
						await server.clearFailures();
						await db.dropDatabase();
					},
				};
			},
		},
	});
}

/** The commands each relation store method sends, failed by the same fail point. */
const RELATION_COMMAND_OF: Record<string, readonly string[]> = {
	// The outage case writes a removal and an addition: a transaction, whose
	// first statement is the delete.
	write: ['delete', 'update'],
	has: ['find'],
	findSubjectSets: ['find'],
	findEntities: ['find'],
	findHolders: ['find'],
	findObjects: ['find'],
	deleteEntity: ['delete'],
};

describeRelationStores({
	name: '@softistx/janus-mongo',
	runner,
	harness: {
		async open() {
			opened += 1;
			const db = server.client.db(`janusRelations${opened}`);
			await syncMongoRelations(db);

			return {
				store: createMongoRelations(db),
				faults: {
					async fail(method) {
						const commands = RELATION_COMMAND_OF[method];
						if (commands === undefined) {
							throw new TypeError(`no command is failed for ${method}`);
						}
						await server.failAlways(commands, 91);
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

/** The commands each API key store method sends, failed by the same fail point. */
const API_KEY_COMMAND_OF: Record<string, readonly string[]> = {
	insertApiKey: ['insert'],
	findApiKey: ['find'],
	listUserApiKeys: ['find'],
	touchApiKey: ['update'],
	revokeApiKey: ['update'],
	revokeUserApiKeys: ['update'],
	deleteUserApiKeys: ['delete'],
	listBoundApiKeys: ['find'],
	listUserBoundApiKeys: ['find'],
	revokeBoundApiKeys: ['update'],
	listExpiringApiKeys: ['find'],
	markApiKeyExpiryNotified: ['update'],
	updateApiKey: ['findAndModify'],
};

describeApiKeyStores({
	name: '@softistx/janus-mongo',
	runner,
	harness: {
		async open() {
			opened += 1;
			const db = server.client.db(`janusApiKeys${opened}`);
			await syncMongoApiKeys(db);

			return {
				store: createMongoApiKeys(db),
				faults: {
					async fail(method) {
						const commands = API_KEY_COMMAND_OF[method];
						if (commands === undefined) {
							throw new TypeError(`no command is failed for ${method}`);
						}
						await server.failAlways(commands, 91);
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

/** The command each invitation store method sends, failed by the same fail point. */
const INVITATION_COMMAND_OF: Record<string, readonly string[]> = {
	findInvitation: ['find'],
	findInvitationByCodeHash: ['find'],
	findPendingInvitation: ['find'],
	listScopeInvitations: ['find'],
	countPendingInvitations: ['aggregate', 'count'],
	countScopeInvitations: ['aggregate', 'count'],
	insertInvitation: ['insert'],
	updateInvitation: ['findAndModify'],
	deleteScopeInvitations: ['delete'],
};

for (const { label, partition } of LAYOUTS) {
	const scoped = partition === undefined ? {} : { partition };

	describeInvitationStores({
		name: `@softistx/janus-mongo${label}`,
		runner,
		harness: {
			async open() {
				opened += 1;
				const db = server.client.db(`janusInvitations${opened}`);
				await (partition === undefined
					? syncMongoInvitations(db)
					: syncMongoInvitationsPartitioned(db));

				return {
					store: createMongoInvitations(db, scoped),
					faults: {
						async fail(method) {
							const commands = INVITATION_COMMAND_OF[method];
							if (commands === undefined) {
								throw new TypeError(`no command is failed for ${method}`);
							}
							await server.failAlways(commands, 91);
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
