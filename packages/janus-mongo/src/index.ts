/**
 * `@softistx/janus-mongo` — the MongoDB adapter for `@softistx/janus`.
 *
 * Implements the stores of the `@softistx/janus` store port (the three required, and the optional `socialLinks` and `passkeys`), and the relation
 * store of `@softistx/janus/permissions`, over one database, on `@softistx/mongo`. It defines **no error class**: every refusal is `@softistx/janus`'s
 * own, from the peer the application installed, so `instanceof` holds across
 * the two packages.
 */

export {
	createMongoAdapter,
	type MongoAdapter,
	syncMongoAdapter,
} from './adapter';
export { createMongoApiKeys, syncMongoApiKeys } from './api-keys';
export {
	apiKeys,
	INVITATION_GRACE_SECONDS,
	invitations,
	janusCollections,
	passkeys,
	sessions,
	socialLinks,
	tokens,
	users,
} from './collections';
export {
	createMongoInvitations,
	type InvitationsOptions,
	type SyncInvitationsOptions,
	syncMongoInvitations,
} from './invitations';
export {
	createMongoRelations,
	relations,
	syncMongoRelations,
} from './relations';
export { createMongoStores, syncMongoStores } from './stores';
