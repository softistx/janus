import type { Db } from 'mongodb';
import { run } from '../translate';
import {
	type MongoSigningKeysOptions,
	parseSigningKeysArguments,
} from './options';
import { createSealer } from './seal';

/** What `resealMongoSigningKeys` did: the records moved to the first key, the ones already under it, and the ones skipped because someone changed them meanwhile (run again). */
export interface MongoSigningKeysResealed {
	readonly resealed: number;
	readonly current: number;
	readonly skipped: number;
}

/**
 * Re-encrypts the partition's stored private keys under the first key of
 * `encryptionKey`, the step between deploying `[newKey, oldKey]` and dropping
 * `oldKey`. Every record is read, published or not; one already under the
 * first key is left alone, and one under a later key is rewritten with a
 * compare-and-set on its old ciphertext, so a concurrent writer is never
 * overwritten (counted as `skipped`: run again until `resealed` and `skipped` are 0). Idempotent: the second run answers
 * `resealed: 0`. A record no key opens rejects with `StoreFailure`: the
 * run stops there, the records before it stay resealed and the ones after it
 * are left for the next run.
 *
 * ```ts
 * await resealMongoSigningKeys(db, { encryptionKey: [newKey, oldKey] });
 * ```
 */
export async function resealMongoSigningKeys(
	db: Db,
	options: MongoSigningKeysOptions,
): Promise<MongoSigningKeysResealed> {
	const { keyring, partition, keys } = parseSigningKeysArguments(
		db,
		options,
		'resealMongoSigningKeys',
	);
	const sealer = createSealer(keyring);
	return run(
		'reseal',
		async () => {
			let resealed = 0;
			let current = 0;
			let skipped = 0;
			for (const doc of await keys.find({ partition }).toArray()) {
				const { jwk, index } = await sealer.openWith(
					doc.sealed,
					doc.partition,
					doc.kid,
				);
				if (index === 0) {
					current++;
					continue;
				}
				const sealed = await sealer.seal(jwk, doc.partition, doc.kid);
				const result = await keys.updateOne(
					{
						_id: doc._id,
						'sealed.iv': doc.sealed.iv,
						'sealed.data': doc.sealed.data,
					},
					{ $set: { sealed } },
				);
				if (result.modifiedCount === 1) resealed++;
				else skipped++;
			}
			return { resealed, current, skipped };
		},
		'signingKeys',
	);
}
