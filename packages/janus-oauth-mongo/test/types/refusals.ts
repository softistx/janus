/**
 * What `@softistx/janus-oauth-mongo` refuses at compile time, and what it fits:
 * each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { createOAuthServer, type OAuthStore } from '@softistx/janus-oauth';
import type { Db, MongoClient } from 'mongodb';
import { z } from 'zod';
import {
	CODE_GRACE_SECONDS,
	createMongoOAuth,
	createMongoSigningKeys,
	oauthCollections,
	purgeMongoOAuthPartition,
	resealMongoSigningKeys,
	syncMongoOAuth,
} from '../../src/index';

declare const db: Db;
declare const client: MongoClient;

const auth = janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

// What it fits: the store is an OAuthStore, wired like any other, and the
// sync is a deployment step that answers a report per collection.
const store: OAuthStore = createMongoOAuth(db);
createOAuthServer({
	auth,
	store: createMongoOAuth(db),
	issuer: 'https://id.example.test',
	resources: { 'https://api.example.test/mcp': { scopes: ['read'] } },
});
const reports: Promise<unknown[]> = syncMongoOAuth(db);
const count: number = oauthCollections.length;
const grace: number = CODE_GRACE_SECONDS;
void store;
void reports;
void count;
void grace;

// A MongoClient is not a database: `client.db()` is.
// @ts-expect-error createMongoOAuth takes a Db
createMongoOAuth(client);

// No database.
// @ts-expect-error db is required
createMongoOAuth();

// The deployment step wants the same Db.
// @ts-expect-error syncMongoOAuth takes a Db
syncMongoOAuth(client);

// The adapter answers the port and no more: no collection leaks out of it.
// @ts-expect-error an OAuthStore has no collections
store.collections;

// A connection URI where a Db is wanted.
// @ts-expect-error a URI is not a Db
createMongoOAuth('mongodb://localhost:27017');

// A partition is a name.
createMongoOAuth(db, { partition: 'issuer-a' });
// @ts-expect-error a partition is a string, not a number
createMongoOAuth(db, { partition: 1 });
// @ts-expect-error a partition is a string, not null: omit it for the default layout
createMongoOAuth(db, { partition: null });

// The signing keys need the master key, as bytes.
// @ts-expect-error createMongoSigningKeys takes { encryptionKey }
createMongoSigningKeys(db);

// @ts-expect-error encryptionKey is 32 bytes, not a string
createMongoSigningKeys(db, { encryptionKey: 'a passphrase' });

// A keyring is a list of byte arrays, never of strings.
// @ts-expect-error encryptionKey is 32 bytes, not a list of strings
createMongoSigningKeys(db, { encryptionKey: ['a passphrase'] });

// Re-sealing needs the keyring.
// @ts-expect-error resealMongoSigningKeys takes { encryptionKey }
void resealMongoSigningKeys(db);

// @ts-expect-error encryptionKey is 32 bytes, not a string
void resealMongoSigningKeys(db, { encryptionKey: 'a passphrase' });

// @ts-expect-error encryptionKey is a list of bytes, not of strings
void resealMongoSigningKeys(db, { encryptionKey: ['a passphrase'] });

// A purge names its partition: there is no "purge everything".
void purgeMongoOAuthPartition(db, { partition: 'issuer-a' });
// @ts-expect-error purgeMongoOAuthPartition takes { partition }
void purgeMongoOAuthPartition(db);
// @ts-expect-error the partition to purge is required
void purgeMongoOAuthPartition(db, {});
