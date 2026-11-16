import { describe, expect, it } from 'bun:test';
import { purgeMongoOAuthPartition } from './purge';
import { createMongoSigningKeys } from './signing-keys/index';
import { createMongoOAuth } from './store/index';

const uri = 'mongodb://user:secret@host/db';

function messageOf(run: () => unknown): string {
	try {
		run();
	} catch (caught) {
		return (caught as Error).message;
	}
	return '';
}

function expectTypeOnly(message: string): void {
	expect(message).toContain('pass the Db');
	expect(message).toContain('(got string)');
	expect(message).not.toContain('secret');
}

describe('a bad Db is reported by type, never by value', () => {
	it('createMongoOAuth', () => {
		expectTypeOnly(messageOf(() => createMongoOAuth(uri as never)));
	});

	it('createMongoSigningKeys', () => {
		expectTypeOnly(
			messageOf(() =>
				createMongoSigningKeys(uri as never, {
					encryptionKey: new Uint8Array(32),
				}),
			),
		);
	});

	it('purgeMongoOAuthPartition', async () => {
		const error = await purgeMongoOAuthPartition(uri as never, {
			partition: 'a',
		}).catch((caught: Error) => caught);
		expectTypeOnly((error as Error).message);
	});

	it('names an object that is not a Db by its type', () => {
		const message = messageOf(() => createMongoOAuth({} as never));
		expect(message).toContain('(got object)');
	});
});
