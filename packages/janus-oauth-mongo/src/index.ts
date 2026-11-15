/**
 * `@softistx/janus-oauth-mongo` — the MongoDB store for `@softistx/janus-oauth`.
 *
 * Implements the `OAuthStore` port over one database, on `@softistx/mongo`:
 * `createMongoOAuth(db)` is the store, `purgeMongoOAuthPartition(db, { partition })` the destructive removal of one partition, `createMongoSigningKeys(db, { encryptionKey })` the encrypted `SigningKeyStore` for JWT access tokens (`resealMongoSigningKeys` moves its records to a new master key), and `syncMongoOAuth(db)` the
 * deployment step that creates its collections and indexes. It defines **no
 * error class**: every refusal is `@softistx/janus`'s own `StoreFailure`.
 */

export {
	CLIENT_GRACE_SECONDS,
	CODE_GRACE_SECONDS,
	DEVICE_GRACE_SECONDS,
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthCollections,
	oauthDeviceAuthorizations,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
	oauthSigningKeys,
} from './collections';
export {
	oauthPartitionedAccessTokens,
	oauthPartitionedClients,
	oauthPartitionedCodes,
	oauthPartitionedCollections,
	oauthPartitionedDeviceAuthorizations,
	oauthPartitionedGrants,
	oauthPartitionedRefreshTokens,
	oauthPartitionedRequests,
} from './partitioned';
export {
	type MongoOAuthPartitionPurge,
	type PurgeMongoOAuthPartitionOptions,
	purgeMongoOAuthPartition,
} from './purge';
export {
	createMongoSigningKeys,
	type MongoSigningKeysOptions,
	type MongoSigningKeysResealed,
	resealMongoSigningKeys,
} from './signing-keys';
export { createMongoOAuth, type MongoOAuthOptions } from './store';
export { syncMongoOAuth, syncMongoOAuthPartitioned } from './sync';
