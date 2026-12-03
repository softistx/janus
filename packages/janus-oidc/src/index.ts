/**
 * `@softistx/janus-oidc` — an OpenID Connect provider on top of
 * `@softistx/janus-oauth`.
 *
 * - `createOidcProvider()` — `tokenResponse()`, the hook that adds a signed
 *   `id_token` to the token endpoint's answer; `endpoints()`, the userinfo
 *   and discovery handlers of one server; `issuers()`, the same for
 *   `createOAuthIssuers`; `backchannelLogout()`, the logout tokens sent to
 *   the clients that registered a `backchannel_logout_uri`.
 *
 * Guides: `docs/guide/getting-started.md`.
 */

export type {
	OidcBackchannelLogoutOptions,
	OidcBackchannelLogoutRequest,
	OidcBackchannelLogoutResult,
	OidcBackchannelLogoutSkip,
} from './backchannel/types';
export { STANDARD_SCOPE_CLAIMS } from './claims/scopes';
export type { OidcAddress, OidcStandardClaims } from './claims/types';
export { createOidcProvider } from './create';
export {
	END_SESSION_REFUSAL_REASONS,
	type EndSessionRefusalReason,
} from './end-session-refusal';
export type {
	OidcClaims,
	OidcClaimsContext,
	OidcConfirmContext,
	OidcConfirmReason,
	OidcEndpointOptions,
	OidcEndpoints,
	OidcEndSessionContext,
	OidcEndSessionOptions,
	OidcEndSessionResult,
	OidcIssuers,
	OidcIssuersOptions,
	OidcProvider,
	OidcProviderOptions,
	OidcScopeClaims,
	OidcSubject,
	OidcTokenSource,
} from './types';
