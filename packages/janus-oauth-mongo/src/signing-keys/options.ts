import { getCollection } from '@softistx/mongo';
import type { Collection, Db } from 'mongodb';
import { oauthSigningKeys } from '../collections';
import { parseKeyring } from './keyring';
import type { SigningKeyDocument } from './records';

export interface MongoSigningKeysOptions {
	/** The master key: 32 random bytes (AES-256-GCM), from your secret manager. Losing it makes every stored key unreadable. A list is a keyring for rotating it: the first key seals, any of them opens (see `resealMongoSigningKeys`). It holds at least one key, 32 bytes each, none twice. */
	readonly encryptionKey: Uint8Array | readonly Uint8Array[];
	/** Keeps several key sets in one collection (one per issuer, say). Defaults to `default`; two partitions never see each other's keys. */
	readonly partition?: string;
}

/** The arguments of a signing-keys entry point checked, or a `TypeError` naming `where`. */
export function parseSigningKeysArguments(
	db: Db,
	options: MongoSigningKeysOptions,
	where: string,
): {
	readonly keyring: readonly Uint8Array[];
	readonly partition: string;
	readonly keys: Collection<SigningKeyDocument>;
} {
	if (typeof db?.collection !== 'function') {
		throw new TypeError(
			`${where}: pass the Db your app opened with @softistx/mongo (got ${db === null ? 'null' : typeof db})`,
		);
	}
	if (typeof options !== 'object' || options === null) {
		throw new TypeError(`${where}: pass { encryptionKey }`);
	}
	const keyring = parseKeyring(options.encryptionKey, where);
	const partition = options.partition ?? 'default';
	if (typeof partition !== 'string' || partition === '') {
		throw new TypeError(`${where}: partition must be a non-empty string`);
	}
	const keys = db.collection(
		getCollection(db, oauthSigningKeys).raw.collectionName,
		{ readPreference: 'primary' },
	) as Collection<SigningKeyDocument>;
	return { keyring, partition, keys };
}
