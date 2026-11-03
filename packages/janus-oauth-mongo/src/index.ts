/**
 * `@nxgt/janus-oauth-mongo` — the MongoDB store for `@nxgt/janus-oauth`.
 *
 * Implements the `OAuthStore` port over one database, on `@nxgt/mongo`:
 * `createMongoOAuth(db)` is the store and `syncMongoOAuth(db)` the
 * deployment step that creates its collections and indexes. It defines **no
 * error class**: every refusal is `@nxgt/janus`'s own `StoreFailure`.
 */

export {
	CLIENT_GRACE_SECONDS,
	CODE_GRACE_SECONDS,
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthCollections,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
} from './collections';
export { createMongoOAuth } from './store';
export { syncMongoOAuth } from './sync';
