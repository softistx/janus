# Troubleshooting `@softistx/janus-social`

Installing `@softistx/janus*` from npm.softistx.com fails with a 401 or 404? See
[the install entry](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see. Wiring mistakes are `TypeError`s
thrown when you call a provider function, before any request; they name the
option and never its value. Failures during a flow are the core's `SocialError`
with the code `PROVIDER_ERROR` and a `reason` for your logs; this package
defines no error class. The refusals the core itself decides (`EMAIL_UNVERIFIED`,
`SIGN_UP_DISABLED`, `SOCIAL_ACCOUNT_TAKEN`, `FLOW_MISMATCH`) are in the
[core's troubleshooting](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md).

## Index

- Wiring: [`"<name>" must be a non-empty string`](#where-name-must-be-a-non-empty-string), [`"<name>" must be an https URL`](#where-name-must-be-an-https-url), [`"redirectUri" must be an https URL (http only on localhost)`](#where-redirecturi-must-be-an-https-url-http-only-on-localhost), [`"scopes" must be an array of scope names with no spaces`](#where-scopes-must-be-an-array-of-scope-names-with-no-spaces), [`"fetch" must be a function`](#where-fetch-must-be-a-function), [`oauth2Provider: "identity" must be a function`](#oauth2provider-identity-must-be-a-function), [`oauth2Provider: "clientAuthentication" must be 'post' or 'basic'`](#oauth2provider-clientauthentication-must-be-post-or-basic), [`oidcStepUp: "acrValues" must be a non-empty array of values with no spaces`](#oidcstepup-acrvalues-must-be-a-non-empty-array-of-values-with-no-spaces), [`oidcStepUp: "maxAge" must be a non-negative integer (seconds)`](#oidcstepup-maxage-must-be-a-non-negative-integer-seconds), [`"pushedAuthorization" must be 'auto' or 'always'`](#where-pushedauthorization-must-be-auto-or-always), [`"dpop" must be true or …`](#where-dpop-must-be-true-or--algorithm-es256--eddsa-), [`microsoft: "tenant" must be common, organizations, …`](#microsoft-tenant-must-be-common-organizations-consumers-a-tenant-id-or-a-domain)
- Flow: [`<step>: the visitor refused the authorization`](#step-the-visitor-refused-the-authorization), [`the authorization response: the identity provider refused …`](#the-authorization-response-the-identity-provider-refused-or-answered-something-unusable), [`the token request: …`](#the-token-request-the-identity-provider-refused-or-answered-something-unusable), [`the token response: …`](#the-token-response-the-identity-provider-refused-or-answered-something-unusable), [`the ID token: …`](#the-id-token-the-identity-provider-refused-or-answered-something-unusable), [`the account request: …` / `GitHub /user…`](#the-account-request--github-user--github-useremails-the-identity-provider-refused-or-answered-something-unusable), [`discovery: …` / `authorization URL: …`](#discovery--authorization-url-the-identity-provider-refused-or-answered-something-unusable), [`the pushed authorization request: …`](#the-pushed-authorization-request-the-identity-provider-refused-or-answered-something-unusable), [`the token response: …` with `use_dpop_nonce`](#the-token-response--with-use_dpop_nonce-in-the-cause), [`the token response: …` with a Bearer token](#the-token-response--with-a-bearer-token-while-dpop-is-on), [`this runtime cannot generate a "EdDSA" DPoP key`](#this-runtime-cannot-generate-a-eddsa-dpop-key), [`<step>: the identity provider could not be reached`](#step-the-identity-provider-could-not-be-reached)
- At the provider's page: [`redirect_uri_mismatch`](#redirect_uri_mismatch-or-the-providers-own-words)
- After the sign-in: [`EMAIL_UNVERIFIED` after a Microsoft sign-up](#email_unverified-after-a-microsoft-sign-up), [`EMAIL_UNVERIFIED` after a GitHub sign-up](#email_unverified-after-a-github-sign-up), [every Microsoft user signs up again](#every-microsoft-user-is-a-new-account-after-a-new-app-registration)

---

## Wiring

### `<where>: "<name>" must be a non-empty string`

`TypeError`, thrown by `google()`, `microsoft()`, `oidcStepUp()`, `oidcProvider()` or `oauth2Provider()`.

**When:** at wiring, for `clientId`, `clientSecret`, `redirectUri`, `hostedDomain`, `tenant`, or a missing endpoint.
**Why:** the option is absent, empty or blank, usually because an environment variable is unset. `<where>` is the function name; `github()` is built on `oauth2Provider`, so its message begins `oauth2Provider:`.
**Fix:** read the variables when the server starts and fail there:

```ts
import { google } from '@softistx/janus-social';

const need = (name: string): string => {
	const value = process.env[name];
	if (value === undefined || value === '') throw new Error(`${name} is not set`);
	return value;
};

export const provider = google({
	clientId: need('GOOGLE_CLIENT_ID'),
	clientSecret: need('GOOGLE_CLIENT_SECRET'),
	redirectUri: need('GOOGLE_REDIRECT_URI'),
});
```

### `<where>: "<name>" must be an https URL`

`TypeError`, for `issuer` (`oidcProvider`, `oidcStepUp`), `authorizationEndpoint` and `tokenEndpoint` (`oauth2Provider`).

**When:** at wiring.
**Why:** the value is not an absolute URL, or its scheme is `http`. Endpoints that carry a secret are `https` only; there is no option to allow insecure requests.
**Fix:** give the `https` URL. For a local identity provider, put a TLS-terminating proxy in front of it.

### `oidcStepUp: "acrValues" must be a non-empty array of values with no spaces`

`TypeError`, thrown by `oidcStepUp()`.

**When:** at wiring.
**Why:** `acrValues` is an empty array, not an array, or holds an empty value or one with a space (the values are sent space-joined, so a space would split one into two).
**Fix:** leave it out for no requirement, or list the values:

```ts
oidcStepUp({ ...options, acrValues: ['urn:example:mfa'] }); // yours: the values the tenant defines
```

### `oidcStepUp: "maxAge" must be a non-negative integer (seconds)`

`TypeError`, thrown by `oidcStepUp()`.

**When:** at wiring.
**Why:** `maxAge` is negative, fractional, `NaN`, or not a number (`'300'`).
**Fix:** pass whole seconds, such as `maxAge: 300`; `0` asks for a fresh authentication every time.

### `<where>: "redirectUri" must be an https URL (http only on localhost)`

`TypeError`.

**When:** at wiring.
**Why:** the redirect URI is not an absolute URL, or is `http` on a host that is not `localhost`, `127.0.0.1` or `[::1]`.
**Fix:**

```ts
const redirectUri = process.env.NODE_ENV === 'production'
	? 'https://app.example.com/auth/google/callback' // yours
	: 'http://localhost:3000/auth/google/callback';
```

### `<where>: "scopes" must be an array of scope names with no spaces`

`TypeError`, for `oidcProvider` and `oauth2Provider`.

**When:** at wiring.
**Why:** `scopes` is a string (`'profile email'`), or an item is empty or holds a space.
**Fix:** one scope per item: `scopes: ['profile', 'email']`.

### `<where>: "timeout" must be a positive number`

`TypeError`.

**When:** at wiring.
**Why:** `timeout` is zero, negative, `NaN` or not a number.
**Fix:** pass milliseconds, such as `timeout: 5000`, or omit it for 10 seconds.

### `<where>: "fetch" must be a function`

`TypeError`.

**When:** at wiring.
**Why:** the `fetch` option is something else (an object, a mocking helper not yet called).
**Fix:** omit it, or pass `fetch` or a function `(input, init) => Promise<Response>`.

### `oauth2Provider: "identity" must be a function`

`TypeError`.

**When:** at wiring.
**Why:** `oauth2Provider` has no ID token to read the account from; `identity` is how it reads it.
**Fix:** give it: see [your own provider](guide/custom-providers.md#plain-oauth-20-oauth2provider).

### `oauth2Provider: "clientAuthentication" must be 'post' or 'basic'`

`TypeError`.

**When:** at wiring.
**Why:** only the two client-secret methods are supported (no `private_key_jwt`).
**Fix:** `clientAuthentication: 'basic'`, or leave it out for `'post'`.

### `microsoft: "tenant" must be common, organizations, consumers, a tenant id or a domain`

`TypeError`.

**When:** at wiring.
**Why:** the value is none of those four, for instance a full URL or a name with a slash.
**Fix:** `tenant: 'organizations'`, or the Directory (tenant) ID from the app registration. See [Microsoft](guide/microsoft.md#tenants).

---

### `<where>: "pushedAuthorization" must be 'auto' or 'always'`

`TypeError`, at wiring.

**Why:** the option is neither `'auto'` nor `'always'`.
**Fix:** use one of the two, or leave it out for `'auto'`.

### `<where>: "dpop" must be true or { algorithm: 'ES256' | 'EdDSA' }`

`TypeError`, at wiring.

**Why:** `dpop` is `false`, or an object whose `algorithm` is not `ES256` or `EdDSA`.
**Fix:** pass `true` (ES256), `{ algorithm: 'EdDSA' }`, or leave it out.

## The flow

`PROVIDER_ERROR` messages read `<step>: <what happened>`. The message never has
a URL, a token or what the provider wrote; the provider's own words are in the
error's `cause`. Log it, and answer the visitor a neutral "try again" (never the
`reason`):

```ts
import { SocialError } from '@softistx/janus';

declare const logger: { warn(entry: object): void };

export function log(error: unknown): void {
	if (error instanceof SocialError && error.code === 'PROVIDER_ERROR') {
		logger.warn({ provider: error.provider, reason: error.reason, message: error.message, cause: error.cause });
	}
}
```

The three sentences are `the visitor refused the authorization` (`reason`
`denied`), `the identity provider refused or answered something unusable`
(`refused`) and `the identity provider could not be reached` (`unreachable`).

### `<step>: the visitor refused the authorization`

`PROVIDER_ERROR`, `reason: 'denied'`, at "the authorization response".

**When:** the visitor pressed Cancel or Deny at the provider, which came back with `error=access_denied`.
**Why:** not a fault. Any other `error` in the callback (`invalid_scope`, `server_error`, `unauthorized_client`) is `refused`.
**Fix:** send the visitor back to your sign-in page with a message; do not retry by itself.

### `the authorization response: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the callback is handled.
**Why:** the callback carries an `error` other than `access_denied`; or has no `code`; or its `iss` (when the provider sends one) is not the provider's. A `state` that is not this flow's is refused by the core first (`FLOW_MISMATCH`).
**Fix:** read the `cause`: oauth4webapi names the parameter. Check the provider's console for what it reported.

### `the token request: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the code is traded at the token endpoint.
**Why:** the provider's answer could not be used as a token response at all (for instance an unsupported operation or an authentication challenge). A rejected code or secret is usually reported one step later, as "the token response".
**Fix:** read the `cause`, then check `clientId`, `clientSecret` and `clientAuthentication`.

### `the token response: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the code was traded and the answer was checked.
**Why:** the common causes, in the `cause`:

- **`invalid_client`**: a wrong or expired client secret. Microsoft: you pasted the secret's *Secret ID*, not its *Value*. GitHub: a secret for another app.
- **`invalid_grant`**: the code was used twice, expired, or `redirectUri` is not byte for byte the one of the authorization request (`redirect_uri_mismatch` can also appear here).
- **An ID token that is expired, issued in the future, or for another audience**: clock skew on `exp` when the server's clock is off by more than a few minutes. Run NTP; the package has no tolerance option.
- **A wrong `nonce`** or an issuer that is not the provider's: the response is for another flow, or the provider is not the one in `issuer`.
- **No access token** in the response, whatever its HTTP status (GitHub answers some errors with a 200).

**Fix:** correct the registration or the clock; start the flow again.

### `the ID token: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the token response was fine, the account is read from the ID token.
**Why:**

- **Google `hostedDomain`**: the `hd` claim is not the domain you asked for (a personal Gmail account, or another Workspace).
- **Microsoft**: the token has no usable `tid`, or the account's tenant is not the one `tenant` allows (`consumers` admits only personal accounts; `organizations` refuses them; a tenant id admits only that organization). It means the wrong kind of account tried to sign in, or `tenant` is wrong.
- **`acrValues` / `maxAge` of `oidcStepUp`**: no longer here. A fixed step-up the ID token does not prove is [`SOCIAL_STEP_UP_UNMET`](#social_step_up_unmet-from-oidcstepup) since 0.5.0.
- **No `sub`**: the ID token does not name an account.
- **No ID token** at all, from an OpenID Connect provider (the `openid` scope was not granted).

**Fix:** sign in with an account the provider is configured for; check `tenant` and `hostedDomain`. See [Google](guide/google.md#one-workspace-domain), [OIDC step-up](guide/oidc-step-up.md#step-up) and [Microsoft](guide/microsoft.md#tenants).

### `SOCIAL_STEP_UP_UNMET` from `oidcStepUp`

`SocialError`, code `SOCIAL_STEP_UP_UNMET` (403), message `the ID token: the identity provider did not prove the step-up this provider requires`. Before 0.5.0 this was `PROVIDER_ERROR` with `reason: 'refused'`.

**When:** the ID token is read, on a provider with `acrValues` or `maxAge`.
**Why:**

- **`acrValues`**: the ID token's `acr` is absent or not one of the values you listed (the visitor signed in with a weaker method, or the tenant does not return `acr`).
- **`maxAge`**: the ID token's `auth_time` is absent, or outside `now - maxAge - 60 s` to `now + 60 s` (the tenant reused an old session, does not return `auth_time`, or the clocks differ by more than the tolerance). `maxAge: 0` means roughly the last minute.

**Fix:** configure the tenant to return `acr` and `auth_time`, or drop the option; check the server's clock. A flow's own `stepUp` request that the core finds unproven is the same code, from the core.

### A step-up flow through `google()` or `microsoft()`: `TypeError` at `start`

**When:** `social.start({ provider: 'google', stepUp: … })`.
**Why:** `google()` and `microsoft()` have `supportsStepUp: false`: Google ignores `acr_values` and Microsoft answers its own `acrs` values, so the request could not be proven. The core refuses before any token, so a provider that ignored the request never looks as if it had stepped up.
**Fix:** use `oidcProvider` or `oidcStepUp` for a tenant that honours `acr_values`.

### A step-up flow with no `acr_values` in common with `oidcStepUp`

`PROVIDER_ERROR`, `reason: 'refused'`, raised at `start`.

**Why:** the flow's `acrValues` and the provider's fixed `acrValues` share no value, so no sign-in could satisfy both. The values are not in the message.
**Fix:** ask for a value the provider lists, or change the provider's `acrValues`.

### `the account request` / `GitHub /user` / `GitHub /user/emails`: the identity provider refused or answered something unusable

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** after the token exchange, the account is read with the access token.
**Why:** for GitHub, `/user` or `/user/emails` did not answer 2xx (a revoked token; for a GitHub App, the **Email addresses** account permission is missing), or `/user` had no numeric `id`. For `oauth2Provider`, your `identity` threw.
**Fix:** for a GitHub App set **Permissions > Account permissions > Email addresses** to read-only. For `identity`, read the `cause`.

### `discovery` / `authorization URL`: the identity provider refused or answered something unusable

`PROVIDER_ERROR`, `reason: 'refused'`, at `start` (the authorization URL) or the first sign-in (discovery).

**When:** `social.start`, for `google()` and `oidcProvider()`.
**Why:** the issuer's `/.well-known/openid-configuration` answered something that is not a discovery document, or its `issuer` is not the one you gave (a trailing slash, a different host), or it has no `authorization_endpoint`.
**Fix:** open `<issuer>/.well-known/openid-configuration` and give `issuer` exactly the `issuer` it states. A failed discovery is not kept: the next sign-in asks again.

### `the pushed authorization request: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the sign-in starts (`authorizationUrl`), for a provider that pushes.
**Why:** the server requires a push, or you set `pushedAuthorization: 'always'`, and either its discovery lists no `pushed_authorization_request_endpoint`, or the endpoint refused the request (the `cause` carries the OAuth `error`, such as `invalid_client` for a wrong secret or `invalid_request` for a parameter it dislikes), or its answer has no `request_uri`.
**Fix:** read the `cause`, check `clientId` and `clientSecret` against the server's registration, and that the discovery document lists the endpoint. A server that needs `dpop_jkt` at PAR is not supported.

```ts
oidcProvider({ issuer, clientId, clientSecret, redirectUri, pushedAuthorization: 'auto' });
```

### `the token response: …` with `use_dpop_nonce` in the cause

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** `dpop` is on and the code is traded.
**Why:** the server asked for its nonce twice. The package retries once with the nonce of the first refusal; a server that rotates its nonce on every call, or rejects the proof for another reason, ends here.
**Fix:** check the `cause`'s `error`; look at the server's log for the proof's `htu` and `htm` (the token endpoint's URL and `POST`).

### `the token response: …` with a Bearer token while `dpop` is on

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** `dpop` is on and the code is traded.
**Why:** the server answered `token_type: Bearer` to a DPoP request: it ignored the proof, so the tokens are not bound to the key. The sign-in is refused rather than silently downgraded.
**Fix:** check that the server supports DPoP for this client and token endpoint (its `dpop_signing_alg_values_supported`), or remove `dpop`.

### `this runtime cannot generate a "EdDSA" DPoP key`

Through the core, `complete` fails as `PROVIDER_ERROR` (`complete: the provider "<name>" failed`, reason `refused`) with this `TypeError` as its `cause`. Only a direct `provider.exchange()` throws the bare `TypeError`.

**When:** `dpop: { algorithm: 'EdDSA' }` (or `ES256`) and the code is traded.
**Why:** the runtime's WebCrypto has no key generation for that algorithm (Ed25519 on an older engine). The `cause` is the engine's `NotSupportedError`.
**Fix:** run on a runtime with Ed25519, or use `dpop: true` (ES256).

### `<step>: the identity provider could not be reached`

`PROVIDER_ERROR`, `reason: 'unreachable'`.

**When:** any step that makes a request.
**Why:** a network error or a timeout reached `fetch` (the request timeout, `timeout`, is 10 seconds by default): DNS, an egress firewall, or a `fetch` you passed that rejects. A refusal with a response is `refused`, not this.
**Fix:** from the server, request the provider's URL by hand. An egress allow-list needs `accounts.google.com`, `oauth2.googleapis.com`, `github.com`, `api.github.com` or `login.microsoftonline.com`, by provider.

---

## At the provider's page

### `redirect_uri_mismatch` (or the provider's own words)

**When:** the visitor lands on an error page of Google, GitHub or Microsoft (`AADSTS50011`) instead of the sign-in.
**Why:** `redirectUri` is not one of the URIs registered with the app, byte for byte: scheme, host, port, path, trailing slash. Typical causes are `http` versus `https`, `www.`, a development port, a trailing `/`.
**Fix:** register the exact string the code passes, in the provider's console (see [Google](guide/google.md#register-the-app), [GitHub](guide/github.md#register-the-app), [Microsoft](guide/microsoft.md#register-the-app)), and make that path the route that calls `social.complete`.

---

## After the sign-in

### `EMAIL_UNVERIFIED` after a Microsoft sign-up

`SocialError`, 403, from `social.complete`.

**When:** a stranger signs in with Microsoft and nobody is created.
**Why:** the e-mail counts only when the ID token's `xms_edov` claim is `true`, and the app registration does not send it. Every Microsoft sign-in is then an unverified e-mail: no sign-up, and no link by e-mail either (`EMAIL_NOT_VERIFIED_FOR_LINK` for an existing user).
**Fix:** **Token configuration > Add optional claim > ID > `xms_edov`** on the app registration, then sign in again (the claim is in new tokens only). See [Microsoft](guide/microsoft.md#the-e-mail).

### `EMAIL_UNVERIFIED` after a GitHub sign-up

`SocialError`, 403.

**When:** a GitHub user signs up and nobody is created.
**Why:** GitHub gives the e-mail only when it is the **primary** address and **verified**; this account has none, or its verified address is not the primary one. A GitHub App without the **Email addresses** permission fails earlier, at `GitHub /user/emails`.
**Fix:** the user verifies their primary address in GitHub's settings, or signs up another way and links GitHub afterwards.

### Every Microsoft user is a new account after a new app registration

**When:** you registered the app again (a new client id) and users who linked Microsoft before can no longer sign in with it.
**Why:** the account id is `sub`, which Microsoft makes pairwise per app registration; a new registration gives new ids, so the stored links match nothing.
**Fix:** keep the app registration. If it has to change, users sign in another way and link Microsoft again (`social.link`).
