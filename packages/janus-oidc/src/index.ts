/**
 * `@softistx/janus-oidc` — an OpenID Connect provider on top of
 * `@softistx/janus-oauth`.
 *
 * - `createOidcProvider()` — `tokenResponse()`, the hook that adds a signed
 *   `id_token` to the token endpoint's answer; `endpoints()`, the userinfo
 *   and discovery handlers of one server; `issuers()`, the same for
 *   `createOAuthIssuers`.
 *
 * Guides: `docs/guide/getting-started.md`.
 */

export { createOidcProvider } from './create';
export type {
	OidcAddress,
	OidcClaims,
	OidcEndpointOptions,
	OidcEndpoints,
	OidcIssuers,
	OidcIssuersOptions,
	OidcProvider,
	OidcProviderOptions,
	OidcStandardClaims,
	OidcSubject,
	OidcTokenSource,
} from './types';
