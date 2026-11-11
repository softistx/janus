import type { SigningKeyStore } from '@softistx/janus-oauth';
import { getCollection } from '@softistx/mongo';
import type { Collection, Db, Document } from 'mongodb';
import { oauthSigningKeys } from '../collections';
import { inTransaction } from '../transaction';
import { duplicateOf, run } from '../translate';
import {
	documentId,
	type SigningKeyDocument,
	toPublicSigningKey,
	toSigningKey,
	toSigningKeyDocument,
} from './records';
import { assertEncryptionKey, createSealer } from './seal';

export interface MongoSigningKeysOptions {
	/** The master key: 32 random bytes (AES-256-GCM), from your secret manager. Losing it makes every stored key unreadable. */
	readonly encryptionKey: Uint8Array;
	/** Keeps several key sets in one collection (one per issuer, say). Defaults to `default`; two partitions never see each other's keys. */
	readonly partition?: string;
}

/** Thrown inside the promote transaction to roll it back when the `next` key is gone. */
class NotNext extends Error {}

/**
 * The `SigningKeyStore` of `@softistx/janus-oauth` over one MongoDB database,
 * the private JWKs encrypted at rest with AES-256-GCM (WebCrypto, a fresh
 * random 12-byte IV per record, the partition and `kid` as additional data).
 *
 * ```ts
 * const keys = createMongoSigningKeys(db, { encryptionKey }); // 32 bytes
 * const oauth = createOAuthServer({ auth, store, keys, ... });
 * ```
 *
 * A key sealed under another master key fails to decrypt: `findKeys` throws
 * `StoreFailure`, never an empty list. `promote` runs in a transaction (a
 * replica set), like `rotateRefreshToken`.
 */
export function createMongoSigningKeys(
	db: Db,
	options: MongoSigningKeysOptions,
): SigningKeyStore {
	if (db === undefined || db === null) {
		throw new TypeError(
			`createMongoSigningKeys: pass the Db your app opened with @softistx/mongo (got ${db})`,
		);
	}
	if (typeof options !== 'object' || options === null) {
		throw new TypeError('createMongoSigningKeys: pass { encryptionKey }');
	}
	assertEncryptionKey(options.encryptionKey);
	const partition = options.partition ?? 'default';
	if (typeof partition !== 'string' || partition === '') {
		throw new TypeError(
			'createMongoSigningKeys: partition must be a non-empty string',
		);
	}
	const sealer = createSealer(options.encryptionKey);
	const keys = db.collection(
		getCollection(db, oauthSigningKeys).raw.collectionName,
		{ readPreference: 'primary' },
	) as Collection<SigningKeyDocument>;

	const published = (now: Date, projection?: Document) =>
		keys
			.find(
				{
					partition,
					$or: [
						{ status: { $in: ['current', 'next'] } },
						{ status: 'retired', publishUntil: { $gt: now } },
					],
				},
				projection === undefined ? {} : { projection },
			)
			.sort({ createdAt: 1, kid: 1 })
			.toArray();

	return {
		findKeys: (now) =>
			run('findKeys', async () => {
				const docs = await published(now);
				return Promise.all(docs.map((doc) => toSigningKey(doc, sealer)));
			}),

		// Never reads `sealed`, so nothing is decrypted.
		findPublicKeys: (now) =>
			run('findPublicKeys', async () => {
				const docs = await published(now, { sealed: 0 });
				return docs.map((doc) => toPublicSigningKey(doc));
			}),

		insertKey: (key) =>
			run('insertKey', async () => {
				const doc = await toSigningKeyDocument(key, partition, sealer);
				const duplicate = await duplicateOf(keys.insertOne(doc));
				// Either index: the kid is held (a retry), or the status is.
				return duplicate === null;
			}),

		promote: (kid, at, publishUntil) =>
			run('promote', async () => {
				const id = documentId(partition, kid);
				const next = await keys.findOne({ _id: id, status: 'next' });
				if (next === null) return false;
				try {
					return await inTransaction(db, async (session) => {
						await keys.updateMany(
							{ partition, status: 'current' },
							{
								$set: {
									status: 'retired',
									slot: null,
									retiredAt: new Date(at.getTime()),
									publishUntil: new Date(publishUntil.getTime()),
								},
							},
							{ session },
						);
						const promoted = await keys.updateOne(
							{ _id: id, status: 'next' },
							{
								$set: {
									status: 'current',
									slot: 'current',
									activatedAt: new Date(at.getTime()),
								},
							},
							{ session },
						);
						if (promoted.modifiedCount !== 1) throw new NotNext();
						return true;
					});
				} catch (error) {
					if (error instanceof NotNext) return false;
					throw error;
				}
			}),

		retire: (kid, at, publishUntil) =>
			run('retire', async () => {
				const result = await keys.updateOne(
					{
						_id: documentId(partition, kid),
						status: { $in: ['current', 'next'] },
					},
					{
						$set: {
							status: 'retired',
							slot: null,
							retiredAt: new Date(at.getTime()),
							publishUntil: new Date(publishUntil.getTime()),
						},
					},
				);
				return result.modifiedCount === 1;
			}),
	};
}
