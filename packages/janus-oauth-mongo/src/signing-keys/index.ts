import type { SigningKeyStore } from '@softistx/janus-oauth';
import { getCollection } from '@softistx/mongo';
import type { Collection, Db } from 'mongodb';
import { oauthSigningKeys } from '../collections';
import type { SigningKeysContext } from './context';
import { promoteSigningKey } from './promote';
import { readSigningKeys } from './read';
import type { SigningKeyDocument } from './records';
import { assertEncryptionKey, createSealer } from './seal';
import { writeSigningKeys } from './write';

export interface MongoSigningKeysOptions {
	/** The master key: 32 random bytes (AES-256-GCM), from your secret manager. Losing it makes every stored key unreadable. */
	readonly encryptionKey: Uint8Array;
	/** Keeps several key sets in one collection (one per issuer, say). Defaults to `default`; two partitions never see each other's keys. */
	readonly partition?: string;
}

/**
 * The `SigningKeyStore` of `@softistx/janus-oauth` over one MongoDB database,
 * the private JWKs encrypted at rest with AES-256-GCM (WebCrypto, a fresh
 * random 12-byte IV per record, the partition and `kid` as additional data).
 *
 * ```ts
 * const keys = createMongoSigningKeys(db, { encryptionKey }); // 32 bytes
 * const oauth = createOAuthServer({ auth, store, accessTokens: { format: 'jwt', keys }, ... });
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
	const ctx: SigningKeysContext = { db, keys, partition, sealer };
	return {
		...readSigningKeys(ctx),
		...writeSigningKeys(ctx),
		...promoteSigningKey(ctx),
	};
}
