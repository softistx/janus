import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { rotateSigningKeys } from '@softistx/janus-oauth';
import { createMongoSigningKeys } from './index';
import { masterKey, now, step, useSigningKeysDb } from './index.fixtures';

const h = useSigningKeysDb('oauthKeysCurrentSpec');

describe('createMongoSigningKeys findCurrentKey', () => {
	it('decrypts only the current key: findCurrentKey ignores a corrupt next key that findKeys cannot read', async () => {
		const store = createMongoSigningKeys(h.db, {
			encryptionKey: masterKey(),
			partition: 'one-decryption',
		});
		await rotateSigningKeys(store, step);
		await rotateSigningKeys(store, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
			every: '90d',
		});
		const before = await store.findCurrentKey(now);
		expect(before?.status).toBe('current');
		await h
			.raw()
			.updateOne(
				{ partition: 'one-decryption', status: 'next' },
				{ $set: { sealed: { iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' } } },
			);
		await expect(store.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
		expect(await store.findCurrentKey(now)).toEqual(before);
	});

	it('answers null from findCurrentKey when the partition holds no current key', async () => {
		const store = createMongoSigningKeys(h.db, {
			encryptionKey: masterKey(),
			partition: 'no-current',
		});
		expect(await store.findCurrentKey(now)).toBeNull();
	});
});
