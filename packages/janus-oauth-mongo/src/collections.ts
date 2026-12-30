import { oauthCodes, oauthRequests } from './authorization-collections';
import { oauthClients } from './clients-collection';
import { oauthDeviceAuthorizations } from './device-collection';
import { oauthDpopReplay } from './dpop-replay-collection';
import { oauthEndedSessions } from './ended-sessions-collection';
import { oauthGrants } from './grants-collection';
import { oauthSigningKeys } from './signing-keys-collection';
import { oauthAccessTokens, oauthRefreshTokens } from './tokens-collections';

/**
 * The ten collections, as `@softistx/mongo` definitions.
 *
 * **What the database holds is the port's record**, with its key under `_id`:
 * the id for a client, a request and a grant, and the `sha256` hash for a
 * code and a token. `_id` is always unique, so **the unique index on each
 * secret hash is the primary key itself**. Nothing else is renamed and
 * nothing is encoded, so a record comes back byte for byte (rule 4).
 *
 * Defining them registers them with `@softistx/mongo`, so an application that
 * deploys with `syncAll(db)` creates these with the rest of its own.
 *
 * **Every TTL index is storage hygiene, not the expiry.** MongoDB's TTL
 * monitor runs about every sixty seconds, so a lapsed record stays readable
 * for up to a minute (more on a loaded server) past its time plus its grace.
 * The server compares `expiresAt` on every read, which is what expires a
 * record.
 */

export {
	CODE_GRACE_SECONDS,
	oauthCodes,
	oauthRequests,
} from './authorization-collections';
export { CLIENT_GRACE_SECONDS, oauthClients } from './clients-collection';
export {
	DEVICE_GRACE_SECONDS,
	oauthDeviceAuthorizations,
} from './device-collection';
export { oauthDpopReplay } from './dpop-replay-collection';
export { oauthEndedSessions } from './ended-sessions-collection';
export { oauthGrants } from './grants-collection';
export { oauthSigningKeys } from './signing-keys-collection';
export { oauthAccessTokens, oauthRefreshTokens } from './tokens-collections';

/** The ten definitions, in the order `syncMongoOAuth` syncs them. */
export const oauthCollections = [
	oauthClients,
	oauthRequests,
	oauthCodes,
	oauthDeviceAuthorizations,
	oauthGrants,
	oauthAccessTokens,
	oauthRefreshTokens,
	oauthEndedSessions,
	oauthSigningKeys,
	oauthDpopReplay,
] as const;
