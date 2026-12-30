/**
 * `@softistx/janus-social` — the providers `@softistx/janus` signs people in
 * with when they come from somewhere else, on oauth4webapi:
 *
 * - `google()`, `github()`, `microsoft()`, `oidcStepUp()` and `clavixProvider()`: the presets, each a few
 *   options (client id and secret, the redirect URI);
 * - `oidcProvider()`: any OpenID Connect provider, by its issuer;
 * - `oauth2Provider()`: a plain OAuth 2.0 provider, with the `identity` that
 *   reads its account.
 *
 * `google()` and `github()` take the client secret as a value or as a file
 * (`clientSecretFile`); `readSecretFile()` is the reader those files go through.
 *
 * Each answers the core's `SocialProvider`; put them under a user type's
 * `social.providers`. This package defines no error class: a refusal is the
 * core's `SocialError` (`PROVIDER_ERROR`), with a `reason` for logs.
 */

export { clavixProvider } from './clavix';
export * from './connections/index';
export { github } from './github';
export { google } from './google';
export { microsoft } from './microsoft';
export { oauth2Provider } from './oauth2';
export { oidcProvider } from './oidc';
export { oidcStepUp } from './oidc-step-up';
export type {
	ClavixProviderOptions,
	DpopAlgorithm,
	GithubOptions,
	GoogleOptions,
	MicrosoftOptions,
	OAuth2Identity,
	OAuth2ProviderOptions,
	OidcProviderOptions,
	OidcSecurityOptions,
	OidcStepUpOptions,
	ProviderCredentials,
	SecretSource,
	SocialFetch,
} from './options';
export { readSecretFile } from './secret-file';
