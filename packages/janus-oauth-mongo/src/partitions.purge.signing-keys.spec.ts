import { describe, expect, it } from 'bun:test';
import { purgeMongoOAuthPartition } from './index';
import {
	fresh,
	seed,
	snapshot,
	useMongoServer,
} from './partitions.purge.fixtures';

useMongoServer();

describe('purgeMongoOAuthPartition', () => {
	it('keeps the signing keys with signingKeys: false', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		const deleted = await purgeMongoOAuthPartition(db, {
			partition: 'a',
			signingKeys: false,
		});

		expect(deleted).toMatchObject({ clients: 1, signingKeys: 0 });
		expect(
			await db
				.collection('oauthSigningKeys')
				.countDocuments({ partition: 'a' }),
		).toBe(1);
		await expect(
			purgeMongoOAuthPartition(db, {
				partition: 'a',
				signingKeys: 'no' as never,
			}),
		).rejects.toThrow('signingKeys is a boolean');
	});

	it('asks what to do with the signing keys of the partition named default, which an unpartitioned deployment shares', async () => {
		const db = await fresh();
		await seed(db, ['default', 'b']);
		const before = await snapshot(db);

		await expect(
			purgeMongoOAuthPartition(db, { partition: 'default' }),
		).rejects.toThrow("the signing keys of the partition 'default'");
		expect(await snapshot(db)).toBe(before);

		expect(
			await purgeMongoOAuthPartition(db, {
				partition: 'default',
				signingKeys: false,
			}),
		).toMatchObject({ clients: 1, grants: 1, signingKeys: 0 });
		expect(
			await purgeMongoOAuthPartition(db, {
				partition: 'default',
				signingKeys: true,
			}),
		).toMatchObject({ clients: 0, signingKeys: 1 });
	});
});
