/**
 * `@softistx/janus-oauth` — an OAuth 2.1 authorization server for `@softistx/janus`,
 * as an add-on package: `@softistx/janus` itself is unchanged.
 *
 * It holds the storage, the authorization-code flow, refresh rotation,
 * revocation, grants, client registration and the HTTP endpoints; the consent
 * screen's GraphQL is the `@softistx/janus-oauth/graphql` subpath, and the
 * MongoDB store is `@softistx/janus-oauth-mongo`. The guide
 * `docs/guide/oauth.md` wires them into an MCP server end to end:
 *
 * - `createOAuthServer()` — authorize, consent, code and refresh exchange,
 *   `revoke`, `grants` and `authenticate` for the API that accepts the
 *   tokens; `OAuthError`;
 *
 * - `createOAuthEndpoints()` — the fetch-style HTTP handlers (metadata,
 *   authorize, token, register, revoke, and `jwks` and `introspect` when on) and `protectedResource()` for the
 *   API: its RFC 9728 metadata and `WWW-Authenticate` challenges;
 *
 * - client registration: `registration` on the options turns on Client ID
 *   Metadata Documents (`createClientMetadataFetcher()` is their guarded
 *   fetcher) and `registerClient()`, RFC 7591 restricted to the redirect URIs
 *   you list;
 *
 * - `createOAuthIssuers()` — several issuers in one process, one cached server
 *   per tenant (`docs/guide/issuers.md`);
 *
 * - `OAuthStore` — the port a database implements: clients, pending
 *   authorization requests, authorization codes, grants, and access and
 *   refresh tokens, stored as hashes only; `assertOAuthStore()` checks one at
 *   wiring time;
 * - `createMemoryOAuthStore()` — its reference, in memory;
 * - `hashOAuthSecret()` and `mintOAuthSecret()` — the sha256 hex a store
 *   holds, and a new secret to hash;
 * - signing keys — `SigningKeyStore`, `createMemorySigningKeys()`,
 *   `rotateSigningKeys()` and `publicJwks()`, which `accessTokens: { format:
 *   'jwt', keys }` signs RFC 9068 access tokens with; `docs/guide/keys.md`;
 * - `bearerCaller()` — who an MCP endpoint's `Authorization: Bearer` is: an
 *   API key or an access token, with its scopes and bound object, or the 401
 *   or 503 to answer; `mcpClientDefaults` — the MCP clients' redirect URIs,
 *   metadata-document hosts and lifetimes;
 * - `@softistx/janus-oauth/conformance` — the suite a store runs;
 * - `@softistx/janus-oauth/graphql` — type definitions and resolvers for the
 *   consent and connected-applications screens.
 */

export {
	type BearerAccounts,
	type BearerApiKey,
	type BearerCaller,
	type BearerCallerOf,
	type BearerCallerOptions,
	type BearerClientCallerOptions,
	type BearerServiceAccounts,
	type BearerServiceCallerOptions,
	type BearerServiceClientCallerOptions,
	type BearerServiceKey,
	bearerCaller,
	type ClientCredentialsCaller,
	type ServiceKeyCaller,
} from './bearer/caller';
export { createDPoPNonces, type DPoPNonces } from './dpop/nonce';
export { type DPoPProofCheck, verifyDPoPProof } from './dpop/proof';
export {
	createMemoryDPoPReplayCache,
	type DPoPReplayCache,
	replayKey,
} from './dpop/replay';
export { jwkThumbprint } from './dpop/thumbprint';
export type { DPoPAlgorithm, DPoPProof } from './dpop/types';
export { basicCredentials } from './http/basic';
export {
	createOAuthEndpoints,
	type OAuthEndpointPaths,
	type OAuthEndpoints,
	type OAuthEndpointsOptions,
	type OAuthIntrospectionCaller,
	type OAuthIntrospectionOptions,
	type OAuthRoute,
} from './http/endpoints';
export type { AuthorizationServerMetadata } from './http/metadata';
export {
	type ChallengeOptions,
	type ProtectedResource,
	type ProtectedResourceOptions,
	protectedResource,
} from './http/protected-resource';
export type { OAuthHandler } from './http/respond';
export {
	createOAuthIssuers,
	type OAuthIssuerKey,
	type OAuthIssuers,
	type OAuthIssuersCache,
	type OAuthIssuersOptions,
	type OAuthIssuersWithEndpoints,
} from './issuers';
export {
	type AccessTokenClaimsContext,
	type AccessTokenClaimsHook,
	RESERVED_ACCESS_TOKEN_CLAIMS,
} from './jwt/sign';
export {
	assertSigningKeyStore,
	createMemorySigningKeys,
	DEFAULT_SIGNING_ALG,
	type Jwks,
	type NewSigningKey,
	type PrivateJwk,
	type PublicJwk,
	type PublicSigningKey,
	publicJwks,
	publicMembers,
	type RotateSigningKeysOptions,
	rotateSigningKeys,
	SIGNING_KEY_STORE_METHODS,
	type SigningAlg,
	type SigningKeyRecord,
	type SigningKeyRotation,
	type SigningKeyStatus,
	type SigningKeyStore,
	type SigningKeyStoreMethod,
} from './keys';
export {
	MCP_CLIENT_REDIRECT_URIS,
	MCP_METADATA_DOCUMENT_HOSTS,
	mcpClientDefaults,
} from './mcp/defaults';
export { isPublicAddress } from './registration/address';
export { backchannelUriProblem } from './registration/backchannel';
export type {
	OAuthCreatedClient,
	OAuthNewClient,
} from './registration/create-client';
export type {
	OAuthDynamicRegistration,
	OAuthRegisteredClient,
} from './registration/dynamic';
export {
	type CheckedAddresses,
	ClientMetadataError,
	type ClientMetadataFetcher,
	createClientMetadataFetcher,
	createGuardedFetch,
	type GuardedFetchOptions,
	isMetadataClientId,
	type MetadataFailure,
	type OAuthMetadataDocumentOptions,
} from './registration/metadata';
export {
	redirectUriAllowed,
	redirectUriMatches,
	redirectUriProblem,
} from './registration/redirect-uri';
export { hashOAuthSecret, mintOAuthSecret } from './secrets';
export type {
	AccessTokenScopesContext,
	AccessTokenScopesHook,
} from './server/access-token-scopes';
export type {
	OAuthApprovalReceipt,
	OAuthApprovalState,
} from './server/approval-receipt';
export type {
	OAuthAuthenticateInput,
	OAuthAuthenticateOptions,
	OAuthAuthentication,
	OAuthClientAuthenticateOptions,
	OAuthClientPrincipal,
	OAuthPrincipal,
	OAuthRefusal,
	OAuthUserAuthentication,
	OAuthUserPrincipal,
} from './server/authenticate';
export * from './server/authorization-details';
export type { AuthorizationView } from './server/authorize';
export type {
	AuthenticateClientOptions,
	OAuthClientCredentials,
	OAuthClientInfo,
	OAuthClientLookup,
} from './server/client-auth';
export type { OAuthClientRequirement } from './server/client-requirement';
export {
	type Consent,
	createOAuthServer,
	type OAuthServer,
} from './server/create';
export type {
	Approved,
	ApproveOptions,
	DenyError,
	DenyOptions,
	OAuthApprover,
	Redirection,
} from './server/decide';
export { deleteClient } from './server/delete-client';
export type { OAuthDeviceAuthorization } from './server/device/authorize';
export type { OAuthDeviceRequestView } from './server/device/decide';
export type { OAuthDeviceOptions } from './server/device/options';
export type { DPoPRequest } from './server/dpop/endpoint-proof';
export type { OAuthDPoPOptions } from './server/dpop/options';
export {
	NoSigningKeyError,
	OAuthError,
	type OAuthErrorCode,
	type OAuthErrorOptions,
	UseDPoPNonceError,
} from './server/errors';
export type {
	OAuthEvent,
	OAuthEventListener,
	OAuthEvents,
	OAuthEventType,
} from './server/events';
export type { OAuthTokenResponse } from './server/exchange';
export type {
	OAuthClientGrantView,
	OAuthGrantListOptions,
	OAuthGrantOwner,
	OAuthGrants,
	OAuthGrantView,
} from './server/grants';
export type {
	OAuthIntrospection,
	OAuthIntrospectOptions,
} from './server/introspect';
export type {
	OAuthAccessTokens,
	OAuthAuth,
	OAuthLifetimes,
	OAuthRegistration,
	OAuthResource,
	OAuthServerOptions,
} from './server/options';
export type { OAuthPushedRequestOptions } from './server/par/options';
export type { OAuthPushedAuthorization } from './server/par/push';
export type { OAuthParams } from './server/params';
export { s256Challenge } from './server/pkce';
export type * from './server/token-exchange';
export {
	type OAuthTokenResponseContext,
	type OAuthTokenResponseHook,
	STANDARD_TOKEN_FIELDS,
} from './server/token-response';
export type { OAuthApprovalUndoOutcome } from './server/undo-approval';
export { oauthClientCountSource } from './store/count';
export { OAUTH_DEVICE_SLOW_DOWN_MS } from './store/device-slow-down';
export { createMemoryOAuthStore } from './store/memory';
export {
	assertOAuthStore,
	OAUTH_STORE_METHODS,
	type OAuthStoreMethod,
} from './store/methods';
export { oauthPageLimit } from './store/page';
export type {
	OAuthAccessTokenRecord,
	OAuthApprovalRef,
	OAuthApprovalUndo,
	OAuthApprovalWithdrawal,
	OAuthAuthorizationRequestRecord,
	OAuthBound,
	OAuthChainField,
	OAuthChainRevocation,
	OAuthChainRevocationCounts,
	OAuthClientAuthMethod,
	OAuthClientCountOptions,
	OAuthClientGrantType,
	OAuthClientId,
	OAuthClientRecord,
	OAuthClientSource,
	OAuthCodeConsumption,
	OAuthCodeRecord,
	OAuthDeviceAuthorizationRecord,
	OAuthDeviceAuthorizations,
	OAuthDeviceDecision,
	OAuthDevicePoll,
	OAuthDevicePollExpectation,
	OAuthGrantId,
	OAuthGrantMatch,
	OAuthGrantReadOptions,
	OAuthGrantRecord,
	OAuthGrantState,
	OAuthGrantSummary,
	OAuthOpenIdFields,
	OAuthPage,
	OAuthPageOptions,
	OAuthRefreshReuse,
	OAuthRefreshTokenRecord,
	OAuthRequestOpenId,
	OAuthResourceRevocation,
	OAuthResourceSelector,
	OAuthRotation,
	OAuthSessionGrant,
	OAuthSessionGrants,
	OAuthSessionRevocation,
	OAuthSessionRevocationCounts,
	OAuthStore,
	OAuthTokenActor,
	OAuthTokenChain,
	OAuthTokenPair,
	SecretHash,
} from './store/types';
export {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from './store/types';
