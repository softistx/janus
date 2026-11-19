/** The building blocks of `oidcConnections`: the record, its check and the read-only source. */

export { checkConnection } from './check';
export { domainOfEmail, normalizeDomain } from './domain';
export type { ResolveHost } from './guarded-fetch';
export type { IssuerCacheSetting } from './issuer-cache';
export { createMemoryConnections } from './memory';
export type {
	OidcConnections,
	OidcConnectionsOptions,
} from './oidc-connections';
export { oidcConnections } from './oidc-connections';
export type {
	ClaimNames,
	ConnectionAlgorithm,
	ConnectionClient,
	ConnectionSource,
	EmailTrust,
	OidcConnection,
} from './types';
export { CONNECTION_ALGORITHMS } from './types';
export type { AllowUrl } from './url-policy';
