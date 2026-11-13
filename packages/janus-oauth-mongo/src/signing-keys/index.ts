import type { SigningKeyStore } from '@softistx/janus-oauth';
import type { Db } from 'mongodb';
import type { SigningKeysContext } from './context';
import {
	type MongoSigningKeysOptions,
	parseSigningKeysArguments,
} from './options';
import { promoteSigningKey } from './promote';
import { readSigningKeys } from './read';
import { createSealer } from './seal';
import { writeSigningKeys } from './write';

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
 * `encryptionKey` may be a list for rotating the master key: the first key
 * seals, any opens. A key sealed under another master key fails to decrypt: `findKeys` throws
 * `StoreFailure`, never an empty list. `promote` runs in a transaction (a
 * replica set), like `rotateRefreshToken`.
 */
export function createMongoSigningKeys(
	db: Db,
	options: MongoSigningKeysOptions,
): SigningKeyStore {
	const { keyring, partition, keys } = parseSigningKeysArguments(
		db,
		options,
		'createMongoSigningKeys',
	);
	const sealer = createSealer(keyring);
	const ctx: SigningKeysContext = { db, keys, partition, sealer };
	return {
		...readSigningKeys(ctx),
		...writeSigningKeys(ctx),
		...promoteSigningKey(ctx),
	};
}

export type { MongoSigningKeysOptions } from './options';
export {
	type MongoSigningKeysResealed,
	resealMongoSigningKeys,
} from './reseal';
