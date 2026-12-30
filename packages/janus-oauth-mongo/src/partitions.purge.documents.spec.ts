import { describe, expect, it } from 'bun:test';
import {
	createMongoOAuth,
	oauthPartitionedCollections,
	purgeMongoOAuthPartition,
} from './index';
import {
	fresh,
	grantOf,
	names,
	OTHERS,
	seed,
	snapshot,
	useMongoServer,
} from './partitions.purge.fixtures';
import { PURGED } from './purge';

useMongoServer();

describe('purgeMongoOAuthPartition', () => {
	it('lists every collection of the partitioned layout, signing keys included', () => {
		expect(names(PURGED.map(([, definition]) => definition))).toEqual(
			names(oauthPartitionedCollections),
		);
	});

	it('deletes every document of the partition in every collection and leaves the other partitions and the default layout byte for byte', async () => {
		const db = await fresh();
		await seed(db, ['a', ...OTHERS]);
		const before = await snapshot(db, 'a');

		const deleted = await purgeMongoOAuthPartition(db, { partition: 'a' });

		expect(deleted).toEqual({
			clients: 1,
			requests: 1,
			codes: 1,
			deviceAuthorizations: 1,
			grants: 1,
			accessTokens: 1,
			refreshTokens: 1,
			endedSessions: 1,
			signingKeys: 1,
		});
		expect(await snapshot(db)).toBe(before);
		for (const { name } of oauthPartitionedCollections) {
			expect(await db.collection(name).countDocuments({ partition: 'a' })).toBe(
				0,
			);
			expect(await db.collection(name).countDocuments()).toBe(OTHERS.length);
		}
	});

	it('answers zeros the second time, and for a partition that never existed', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);
		const zeros = {
			clients: 0,
			requests: 0,
			codes: 0,
			deviceAuthorizations: 0,
			grants: 0,
			accessTokens: 0,
			refreshTokens: 0,
			endedSessions: 0,
			signingKeys: 0,
		};

		await purgeMongoOAuthPartition(db, { partition: 'a' });
		const after = await snapshot(db);

		expect(await purgeMongoOAuthPartition(db, { partition: 'a' })).toEqual(
			zeros,
		);
		expect(await purgeMongoOAuthPartition(db, { partition: 'never' })).toEqual(
			zeros,
		);
		expect(await snapshot(db)).toBe(after);
	});

	it('removes what the store of the partition wrote, and nothing of another store', async () => {
		const db = await fresh();
		const a = createMongoOAuth(db, { partition: 'a' });
		const b = createMongoOAuth(db, { partition: 'b' });
		const plain = createMongoOAuth(db);
		const grant = grantOf('grant-1');
		await a.upsertGrant(grant);
		await b.upsertGrant(grant);
		await plain.upsertGrant(grant);

		const deleted = await purgeMongoOAuthPartition(db, { partition: 'a' });

		expect(deleted.grants).toBe(1);
		expect(await a.findGrant('grant-1')).toBeNull();
		expect(await b.findGrant('grant-1')).toEqual(grant);
		expect(await plain.findGrant('grant-1')).toEqual(grant);
	});
});
