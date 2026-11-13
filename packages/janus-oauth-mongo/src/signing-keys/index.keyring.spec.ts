import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { rotateSigningKeys } from '@softistx/janus-oauth';
import type { Collection, Db } from 'mongodb';
import { createMongoSigningKeys, resealMongoSigningKeys } from './index';
import { masterKey, now, step, useSigningKeysDb } from './index.fixtures';
import type { SigningKeyDocument } from './records';

const h = useSigningKeysDb('oauthKeyringSpec');

/** A partition holding one key sealed under `oldKey`. */
async function sealedUnder(oldKey: Uint8Array, partition: string) {
	const old = createMongoSigningKeys(h.db, {
		encryptionKey: oldKey,
		partition,
	});
	await rotateSigningKeys(old, step);
	return old;
}

describe('createMongoSigningKeys with a keyring', () => {
	it('opens a record sealed under an old key, and seals a new one under the first', async () => {
		const [oldKey, newKey] = [masterKey(), masterKey()];
		const old = await sealedUnder(oldKey, 'ring');
		const ring = createMongoSigningKeys(h.db, {
			encryptionKey: [newKey, oldKey],
			partition: 'ring',
		});
		expect(await ring.findKeys(now)).toEqual(await old.findKeys(now));
		await rotateSigningKeys(ring, {
			...step,
			now: new Date(now.getTime() + 90 * 86_400_000),
		});
		const docs = await h
			.raw()
			.find({ partition: 'ring' })
			.sort({ createdAt: 1 })
			.toArray();
		expect(docs).toHaveLength(2);
		// The new record opens under the new key alone; the old one needs the old key.
		const onlyNew = await resealMongoSigningKeys(h.db, {
			encryptionKey: [newKey],
			partition: 'ring',
		}).catch((error: unknown) => error);
		expect(onlyNew).toBeInstanceOf(StoreFailure);
		expect(
			await resealMongoSigningKeys(h.db, {
				encryptionKey: [newKey, oldKey],
				partition: 'ring',
			}),
		).toEqual({ resealed: 1, current: 1, skipped: 0 });
	});

	it('rejects with StoreFailure once the list no longer holds the old key', async () => {
		await sealedUnder(masterKey(), 'dropped');
		const ring = createMongoSigningKeys(h.db, {
			encryptionKey: [masterKey(), masterKey()],
			partition: 'dropped',
		});
		await expect(ring.findKeys(now)).rejects.toBeInstanceOf(StoreFailure);
		await expect(ring.findKeys(now)).rejects.toThrow(
			'signingKeys.findKeys: the store could not answer',
		);
	});

	it('validates the list at construction', () => {
		const bad = [[], [masterKey(), new Uint8Array(16)]];
		for (const encryptionKey of bad) {
			expect(() => createMongoSigningKeys(h.db, { encryptionKey })).toThrow(
				TypeError,
			);
		}
		const key = masterKey();
		expect(() =>
			createMongoSigningKeys(h.db, {
				encryptionKey: [key, new Uint8Array(key)],
			}),
		).toThrow('encryptionKey[1] is the same key as encryptionKey[0]');
	});
});

describe('resealMongoSigningKeys', () => {
	it('moves the records to the first key and is idempotent', async () => {
		const [oldKey, newKey] = [masterKey(), masterKey()];
		await sealedUnder(oldKey, 'reseal');
		const encryptionKey = [newKey, oldKey];
		expect(
			await resealMongoSigningKeys(h.db, {
				encryptionKey,
				partition: 'reseal',
			}),
		).toEqual({ resealed: 1, current: 0, skipped: 0 });
		expect(
			await resealMongoSigningKeys(h.db, {
				encryptionKey,
				partition: 'reseal',
			}),
		).toEqual({ resealed: 0, current: 1, skipped: 0 });
		const alone = createMongoSigningKeys(h.db, {
			encryptionKey: newKey,
			partition: 'reseal',
		});
		expect(await alone.findKeys(now)).toHaveLength(1);
	});

	it('skips a record changed meanwhile (compare-and-set)', async () => {
		const [oldKey, newKey] = [masterKey(), masterKey()];
		await sealedUnder(oldKey, 'cas');
		const before = await h.raw().findOne({ partition: 'cas' });
		if (before === null) throw new Error('no document');
		// A concurrent writer re-seals the record just before this run's write.
		const racing = (collection: Collection<SigningKeyDocument>) =>
			new Proxy(collection, {
				get(target, property) {
					if (property !== 'updateOne') return Reflect.get(target, property);
					return async (...args: Parameters<typeof target.updateOne>) => {
						await target.updateOne(
							{ _id: before._id },
							{
								$set: { sealed: { ...before.sealed, iv: 'AAAAAAAAAAAAAAAA' } },
							},
						);
						return target.updateOne(...args);
					};
				},
			});
		const db = new Proxy(h.db, {
			get(target, property) {
				if (property !== 'collection') return Reflect.get(target, property);
				return (...args: Parameters<Db['collection']>) =>
					racing(target.collection(...args) as never);
			},
		});
		expect(
			await resealMongoSigningKeys(db, {
				encryptionKey: [newKey, oldKey],
				partition: 'cas',
			}),
		).toEqual({ resealed: 0, current: 0, skipped: 1 });
		const after = await h.raw().findOne({ partition: 'cas' });
		expect(after?.sealed.iv).toBe('AAAAAAAAAAAAAAAA');
	});

	it('rejects with StoreFailure for a record no key opens', async () => {
		await sealedUnder(masterKey(), 'lost');
		await expect(
			resealMongoSigningKeys(h.db, {
				encryptionKey: [masterKey()],
				partition: 'lost',
			}),
		).rejects.toBeInstanceOf(StoreFailure);
	});

	it('validates its arguments', async () => {
		await expect(
			resealMongoSigningKeys(undefined as never, {
				encryptionKey: masterKey(),
			}),
		).rejects.toThrow(TypeError);
		await expect(
			resealMongoSigningKeys(h.db, { encryptionKey: [] }),
		).rejects.toThrow(TypeError);
	});
});
