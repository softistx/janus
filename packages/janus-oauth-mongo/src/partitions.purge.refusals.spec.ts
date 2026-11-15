import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { purgeMongoOAuthPartition } from './index';
import {
	fresh,
	seed,
	server,
	snapshot,
	useMongoServer,
} from './partitions.purge.fixtures';

useMongoServer();

describe('purgeMongoOAuthPartition', () => {
	it('refuses a missing, empty or non-string partition before deleting anything', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);
		const before = await snapshot(db);
		const bad = [
			undefined,
			null,
			{},
			{ partition: '' },
			{ partition: undefined },
			{ partition: null },
			{ partition: 1 },
			{ partition: ['a'] },
			{ partition: { $ne: 'b' } },
			'a',
		];

		for (const options of bad) {
			await expect(
				purgeMongoOAuthPartition(db, options as never),
			).rejects.toBeInstanceOf(TypeError);
		}
		await expect(
			purgeMongoOAuthPartition(undefined as never, { partition: 'a' }),
		).rejects.toThrow('pass the Db');
		await expect(
			purgeMongoOAuthPartition(db, { partition: '' }),
		).rejects.toThrow(
			'purgeMongoOAuthPartition: partition must be a non-empty string',
		);
		expect(await snapshot(db)).toBe(before);
	});

	it('reports an outage as a StoreFailure, and finishes on the next run', async () => {
		const db = await fresh();
		await seed(db, ['a', 'b']);

		await server.failAlways(['delete'], 91);
		try {
			await expect(
				purgeMongoOAuthPartition(db, { partition: 'a' }),
			).rejects.toBeInstanceOf(StoreFailure);
		} finally {
			await server.clearFailures();
		}

		expect(
			(await purgeMongoOAuthPartition(db, { partition: 'a' })).clients,
		).toBe(1);
	});
});
