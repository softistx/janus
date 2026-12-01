/**
 * Client ID Metadata Documents: a client whose `client_id` is the https URL
 * of a JSON document it hosts. The fetch is the dangerous part (the server
 * calls a URL an anonymous caller chose), so it is narrow: https only, no
 * redirect, a small body, a short deadline, public addresses only.
 */

export { ClientMetadataError, type MetadataFailure } from '../errors';
export {
	type ClientMetadataFetcher,
	createClientMetadataFetcher,
	type OAuthMetadataDocumentOptions,
} from './fetcher';
export { createGuardedFetch, type GuardedFetchOptions } from './guarded-fetch';
export type { CheckedAddresses } from './pinned';
export { isMetadataClientId } from './url';
