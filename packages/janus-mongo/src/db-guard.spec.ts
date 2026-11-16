import { describe, expect, it } from 'bun:test';
import {
	purgeMongoInvitationsPartition,
	purgeMongoStoresPartition,
} from './purge';

const uri = 'mongodb://user:secret@host/db';

describe('a bad Db is reported by type, never by value', () => {
	it.each([
		['purgeMongoStoresPartition', purgeMongoStoresPartition],
		['purgeMongoInvitationsPartition', purgeMongoInvitationsPartition],
	])('%s', async (_name, purge) => {
		const error = await purge(uri as never, { partition: 'a' }).catch(
			(caught: Error) => caught,
		);
		const message = (error as Error).message;
		expect(message).toContain('pass the Db');
		expect(message).toContain('(got string)');
		expect(message).not.toContain('secret');
	});
});
