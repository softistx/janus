import { describe, expect, it } from 'bun:test';
import { purgeMongoStoresPartition } from './purge';

describe('a bad Db is reported by type, never by value', () => {
	it('purgeMongoStoresPartition', async () => {
		const error = await purgeMongoStoresPartition(
			'mongodb://user:secret@host/db' as never,
			{ partition: 'a' },
		).catch((caught: Error) => caught);
		const message = (error as Error).message;
		expect(message).toContain('pass the Db');
		expect(message).toContain('(got string)');
		expect(message).not.toContain('secret');
	});
});
