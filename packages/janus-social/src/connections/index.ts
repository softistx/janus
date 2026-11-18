/** The building blocks of `oidcConnections`: the record, its check and the read-only source. */

export { checkConnection } from './check';
export { createMemoryConnections } from './memory';
export type {
	ClaimNames,
	ConnectionAlgorithm,
	ConnectionClient,
	ConnectionSource,
	EmailTrust,
	OidcConnection,
} from './types';
export { CONNECTION_ALGORITHMS } from './types';
