/**
 * `@softistx/janus-mongo` — the MongoDB adapter for `@softistx/janus`.
 *
 * Implements all three stores of the `@softistx/janus` store port, and the relation
 * store of `@softistx/janus/permissions`, over one database, on `@nxgt/mongo`. It defines **no error class**: every refusal is `@softistx/janus`'s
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
	janusCollections,
	sessions,
	tokens,
	users,
} from './collections';
export {
	createMongoRelations,
	relations,
	syncMongoRelations,
} from './relations';
export { createMongoStores, syncMongoStores } from './stores';
