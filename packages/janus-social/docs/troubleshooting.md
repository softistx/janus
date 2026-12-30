# Troubleshooting `@softistx/janus-social`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see. Wiring mistakes are `TypeError`s
thrown when you call a provider function, before any request; they name the
option and never its value. Failures during a flow are the core's `SocialError`
with the code `PROVIDER_ERROR` and a `reason` for your logs; this package
defines no error class. The refusals the core itself decides (`EMAIL_UNVERIFIED`,
`SIGN_UP_DISABLED`, `SOCIAL_ACCOUNT_TAKEN`, `FLOW_MISMATCH`) are in the
[core's troubleshooting](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md).

## Index

- Wiring: [`"<name>" must be a non-empty string`](#where-name-must-be-a-non-empty-string), [`"<name>" must be an https URL`](#where-name-must-be-an-https-url), [`"redirectUri" must be an https URL (http only on localhost)`](#where-redirecturi-must-be-an-https-url-http-only-on-localhost), [`"scopes" must be an array of scope names with no spaces`](#where-scopes-must-be-an-array-of-scope-names-with-no-spaces), [`"fetch" must be a function`](#where-fetch-must-be-a-function), [`oauth2Provider: "identity" must be a function`](#oauth2provider-identity-must-be-a-function), [`oauth2Provider: "clientAuthentication" must be 'post' or 'basic'`](#oauth2provider-clientauthentication-must-be-post-or-basic), [`oidcStepUp: "acrValues" must be a non-empty array of values with no spaces`](#oidcstepup-acrvalues-must-be-a-non-empty-array-of-values-with-no-spaces), [`oidcStepUp: "maxAge" must be a non-negative integer (seconds)`](#oidcstepup-maxage-must-be-a-non-negative-integer-seconds), [`"clientSecretFile" …`](#where-clientsecretfile-), [`"clientSecret" and "clientSecretFile" cannot both be given`](#where-clientsecret-and-clientsecretfile-cannot-both-be-given), [`clavixProvider: "trustProviderMfa" must be a boolean`](#clavixprovider-trustprovidermfa-must-be-a-boolean), [`clavixProvider: "mfaMaxAge" must be a positive integer`](#clavixprovider-mfamaxage-must-be-a-positive-integer), [`"pushedAuthorization" must be 'auto' or 'always'`](#where-pushedauthorization-must-be-auto-or-always), [`"dpop" must be true or …`](#where-dpop-must-be-true-or--algorithm-es256--eddsa-), [`microsoft: "tenant" must be common, organizations, …`](#microsoft-tenant-must-be-common-organizations-consumers-a-tenant-id-or-a-domain)
- Flow: [`<step>: the visitor refused the authorization`](#step-the-visitor-refused-the-authorization), [`the authorization response: the identity provider refused …`](#the-authorization-response-the-identity-provider-refused-or-answered-something-unusable), [`the token request: …`](#the-token-request-the-identity-provider-refused-or-answered-something-unusable), [`the token response: …`](#the-token-response-the-identity-provider-refused-or-answered-something-unusable), [`the ID token: …`](#the-id-token-the-identity-provider-refused-or-answered-something-unusable), [`the account request: …` / `GitHub /user…`](#the-account-request--github-user--github-useremails-the-identity-provider-refused-or-answered-something-unusable), [`discovery: …` / `authorization URL: …`](#discovery--authorization-url-the-identity-provider-refused-or-answered-something-unusable), [`the pushed authorization request: …`](#the-pushed-authorization-request-the-identity-provider-refused-or-answered-something-unusable), [`the token response: …` with `use_dpop_nonce`](#the-token-response--with-use_dpop_nonce-in-the-cause), [`the token response: …` with a Bearer token](#the-token-response--with-a-bearer-token-while-dpop-is-on), [`this runtime cannot generate a "EdDSA" DPoP key`](#this-runtime-cannot-generate-a-eddsa-dpop-key), [`<step>: the identity provider could not be reached`](#step-the-identity-provider-could-not-be-reached)
- OIDC connections: [the record's `TypeError`s](#checkconnection-the-record-must-be-an-object), [`"claims" must be an object`](#checkconnection-claims-must-be-an-object), [the options'](#oidcconnections-the-options-must-be-an-object), [the stored connection is refused](#oidcconnections-the-stored-connection-id-is-malformed-and-is-refused), [a callback that is not the connection's](#the-authorization-response-the-identity-provider-refused-or-answered-something-unusable-with-no-cause-connections), [`callback`'s `TypeError`s](#oidcconnectionscallback-the-id-must-be-a-provider-name), [`"requireIssParameter" must be a boolean`](#checkconnection-requireissparameter-must-be-a-boolean), [discovery](#discovery-the-identity-provider-refused-or-answered-something-unusable-connections), [the ID token `check`](#the-id-token-the-identity-provider-refused-or-answered-something-unusable-with-check-in-the-cause-connections), [the userinfo request](#the-userinfo-request-the-identity-provider-refused-or-answered-something-unusable-connections), [`"hostedDomain" must be a domain`](#hosteddomain-must-be-a-domain-checkconnection-and-google), [`"userinfo" must be a boolean`](#checkconnection-userinfo-must-be-a-boolean), [`"userinfo" cannot be combined with "dpop"`](#checkconnection-userinfo-cannot-be-combined-with-dpop-userinfo-is-called-with-a-bearer-token-only), [e-mail not vouched for](#email_unverified-or-email_not_verified_for_link-after-an-oidc-connection-sign-in)
- At the provider's page: [`redirect_uri_mismatch`](#redirect_uri_mismatch-or-the-providers-own-words)
- After the sign-in: [`EMAIL_UNVERIFIED` after a provider sign-in](#email_unverified-after-a-provider-sign-in), [second factor still asked after a provider sign-in](#second-factor-still-asked-after-a-provider-sign-in), [`EMAIL_UNVERIFIED` after a Microsoft sign-up](#email_unverified-after-a-microsoft-sign-up), [`EMAIL_UNVERIFIED` after a GitHub sign-up](#email_unverified-after-a-github-sign-up), [every Microsoft user signs up again](#every-microsoft-user-is-a-new-account-after-a-new-app-registration)

- Command: [`clavix-export: …`](#clavix-export-)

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

`TypeError`, for `issuer` (`oidcProvider`, `oidcStepUp`, `clavixProvider`), `authorizationEndpoint` and `tokenEndpoint` (`oauth2Provider`).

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

### `<where>: "clientSecretFile" …`

`TypeError`, thrown by `clavixProvider()`, by `google()` and `github()` when they are given `clientSecretFile`, and by `readSecretFile()` (with the `where` and the name you pass). The message names the option, never the path's content or the secret.

**When:** at wiring.
**Why:** one of these, by the end of the message:

- `must be a non-empty string`: the path is blank or not a string, or `clavixProvider` got none (it has no `clientSecret` option: its secret is never an option value).
- `names a file that does not exist`, `names a file this process may not read`, `must name a file that can be read`: the path is wrong, the file's permissions refuse this process, or the read failed.
- `must name a regular file`: the path is a directory, a FIFO, a socket or a device. A symbolic link is followed, so its target is what is checked.
- `must be readable by its owner only (chmod 600)`: group or others hold a permission bit on the file (`0640` and `0644` are refused; `0600` and `0400` are accepted). Not checked on Windows.
- `must be owned by the user this process runs as`: another user owns the file. Not checked on Windows.
- `must name a file that is not empty`: the file holds only whitespace.

**Fix:** write the secret to a file only the application's user can read, and give its path.

```sh
install -m 600 /dev/null /run/secrets/idp_client_secret
printf '%s' "$SECRET" > /run/secrets/idp_client_secret   # from your secret store, never a command line you log
```

In Docker Compose, a file secret keeps the host file's owner and mode, so give the file to the container's user on the host, then mount it:

```sh
# once, on the host: copy the secret (kept in ./idp_client_secret.src)
# so the file belongs to the container's user and only it can read it
mkdir -p ./secrets
sudo install -m 0400 -o 10001 ./idp_client_secret.src ./secrets/idp_client_secret
rm ./idp_client_secret.src
```

```yaml
services:
  app:
    user: '10001' # the user the application runs as
    secrets:
      - idp_client_secret
secrets:
  idp_client_secret:
    file: ./secrets/idp_client_secret
```

The `install` step needs a Linux Docker engine: Docker Desktop on macOS shows a mounted secret as owned by root (uid 0)
whatever the host's owner, so the owner check cannot pass in a container there. Run the application on the host
while you develop.

In Kubernetes, a Secret volume belongs to root and `fsGroup` adds a group bit, so copy it with an init container into an in-memory `emptyDir` as a `0400` file owned by the application's user, and point `clientSecretFile` at the copy (fragments of the pod spec):

```yaml
initContainers:
  - name: idp-secret
    image: busybox:1.37
    command:
      - sh
      - -c
      - install -m 0400 -o 10001 /in/idp_client_secret /run/idp/idp_client_secret
    securityContext:
      runAsUser: 0 # only to give the copy to the application's user
    volumeMounts:
      - { name: idp-in, mountPath: /in, readOnly: true }
      - { name: idp, mountPath: /run/idp }
containers:
  - name: app
    securityContext:
      runAsUser: 10001
    volumeMounts:
      - { name: idp, mountPath: /run/idp, readOnly: true }
volumes:
  - name: idp-in
    secret:
      secretName: idp-client
  - name: idp
    emptyDir:
      medium: Memory
```

Its `runAsUser: 0` needs a namespace that does not enforce `runAsNonRoot`.

The file is read once, when `clavixProvider()` runs: a rotated secret needs a restart.

### `<where>: "clientSecret" and "clientSecretFile" cannot both be given`

`TypeError`, thrown by `google()` and `github()`.

**When:** at wiring.
**Why:** the options hold both, often because one configuration object sets the value and another adds the file.
**Fix:** keep one. Drop `clientSecret` to read the file.

```ts
google({ clientId, clientSecretFile: '/run/secrets/google_client_secret', redirectUri });
```

### `clavixProvider: "trustProviderMfa" must be a boolean`

`TypeError`, thrown by `clavixProvider()`.

**When:** at wiring.
**Why:** the value is not `true` or `false`.
**Fix:** pass `true` or `false`, or leave it out (off).

### `clavixProvider: "mfaMaxAge" must be a positive integer`

`TypeError`, thrown by `clavixProvider()`.

**When:** at wiring.
**Why:** the value is not a number, or is `0`, negative or not an integer: each of them throws.
**Fix:** pass whole seconds above zero, such as `mfaMaxAge: 3600`, or leave it out (`43200`, 12 hours).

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
**Fix:** read the `cause`: oauth4webapi names the parameter. Check the provider's console for what it reported. With no `cause`, on an OIDC connection, see [the next entry](#the-authorization-response-the-identity-provider-refused-or-answered-something-unusable-with-no-cause-connections).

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
- **`clavixProvider` with `trustProviderMfa`**: the ID token is signed with anything but `ES256` or `EdDSA`, or its signature does not verify against the issuer's keys (a token signed by another party, a key the issuer rotated away, or an unreachable JWKS). An unverified e-mail is not refused here: the preset hands it over as `emailVerified: false` and the core answers `EMAIL_UNVERIFIED` (see [after the sign-in](#email_unverified-after-a-provider-sign-in)).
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

For an **OIDC connection**, the default transport connects straight to the addresses the guard checked ([DNS rebinding](guide/oidc-connections.md#dns-rebinding-the-connection-goes-to-the-checked-address)). A server that reaches the internet only through a proxy must name it in `HTTPS_PROXY` (the requests then go through the platform's `fetch`), or pass its own `fetch`:

```ts
// Behind a proxy the runtime's fetch knows: hand it over, unpinned.
oidcConnections({ source, redirectUri, fetch: (input, init) => fetch(input, init) });
```

## OIDC connections

Records are checked by `checkConnection` (and by `createMemoryConnections`, which calls it); a record with several problems throws **one** `TypeError` with one line per problem, so read every line. Messages name a field and never a value. `"scopes"`, `"pushedAuthorization"`, `"dpop"`, `"acrValues"` and `"maxAge"` of a record read as in the [wiring entries](#where-scopes-must-be-an-array-of-scope-names-with-no-spaces) above, with `checkConnection:` in front. The `oidcConnections(...)` options are checked at construction.

### `checkConnection: the record must be an object`

`TypeError`.

**When:** `checkConnection` got something that is not an object (a `null` row, an array, a string).
**Why:** your table answered an empty or mistyped row.
**Fix:** pass the parsed record; do not pass a JSON string.

### `checkConnection: "id" must match /^[a-z][a-z0-9-]{0,31}$/`

`TypeError`.

**When:** `checkConnection`, or `resolve` (the stored record is refused).
**Why:** `id` is the provider name the sign-in URL and the links carry: lowercase letters, digits and `-`, starting with a letter, at most 32 characters.
**Fix:** rename it before any account is linked; never rename it afterwards.

### `checkConnection: "<key>" is not a known field`

`TypeError`.

**When:** `checkConnection`, for a top-level key (`"foo"`) or one of `client` (`"client.foo"`).
**Why:** an unknown key is refused so that a typo does not silently disable a setting (`emailtrust`, `domain`, `idTokenAlg`).
**Fix:** fix the spelling; the keys are `id`, `issuer`, `client`, `domains`, `revision`, `emailTrust`, `scopes`, `claims`, `stepUp`, `requireIssParameter`, `userinfo`, `hostedDomain`, `pushedAuthorization`, `dpop`.

### `checkConnection: "issuer" must be an https URL`

`TypeError`.

**When:** the issuer is missing, not a URL, or not `https`.
**Why:** discovery is read from it, and `http` is never allowed.
**Fix:** write the issuer as the provider's discovery document states it.

### `checkConnection: "issuer" must have no query, fragment or credentials`

`TypeError`.

**When:** the issuer carries `?…`, `#…` or `user:pass@`.
**Why:** the issuer is compared byte for byte with the one the discovery document names.
**Fix:** use the bare issuer URL.

### `checkConnection: "issuer" must be written with a lowercase https scheme and host`

`TypeError`.

**When:** `HTTPS://…` or an upper-case host.
**Why:** the stored text is what discovery must repeat, and the provider writes it in lowercase.
**Fix:** lowercase the scheme and host; keep the path as the provider states it.

### `checkConnection: "issuer" must have no empty, "." or ".." path segment`

`TypeError`.

**When:** `https://x.example//tenant`, `/./` or `/../` in the path.
**Why:** a path the URL parser would rewrite would never equal the issuer the document names.
**Fix:** remove the segment; a single trailing slash is allowed only if the provider's issuer has it.

### `checkConnection: "client" must be an object`

`TypeError`.

**When:** `client` is absent or not an object.
**Why:** the record has no client registration.
**Fix:** give `client: { id, secret }`.

### `checkConnection: "client.id" must be a non-empty string`

`TypeError`.

**When:** `client.id` (or `client.secret`, with that name in the message) is absent or blank.
**Why:** a value was not set, usually a secret read from an unset variable.
**Fix:** set it; the secret is never printed.

### `checkConnection: "client.authentication" must be 'post' or 'basic'`

`TypeError`.

**When:** the field holds another value.
**Why:** only those two methods are supported.
**Fix:** use `'post'` or `'basic'`, or leave it out to follow the server's list.

### `checkConnection: "client.idTokenSignedResponseAlg" must be one of RS256, RS384, RS512, PS256, PS384, PS512, ES256, ES384, ES512, EdDSA (never none or HS*)`

`TypeError`.

**When:** the pinned algorithm is `none`, `HS256`… or a typo.
**Why:** the ID token's signature is verified with the issuer's public keys, so symmetric and unsigned tokens are refused.
**Fix:** pin an asymmetric algorithm the provider uses, or leave it out.

### `checkConnection: "domains" must be an array of e-mail domains`

`TypeError`.

**When:** `domains` is absent or not an array.
**Why:** the domains are what make an address trusted and what home-realm discovery reads.
**Fix:** give an array of strings.

### `checkConnection: "domains" holds a value that is not a domain name`

`TypeError`.

**When:** an entry is empty, has an empty or over-long label, an `_`, an IP literal, or an address (`ada@acme.example`).
**Why:** only a domain name can own an address.
**Fix:** write the bare domain (`acme.example`); Unicode names are converted to punycode.

### `checkConnection: "domains" must not be empty unless emailTrust is 'claim'`

`TypeError`.

**When:** no domain with `'claimAndDomain'` or `'domain'`.
**Why:** the trust policy needs a domain an address can belong to.
**Fix:** add the customer's domain (proved by them), or choose `'claim'` knowing [its risk](#checkconnection-emailtrust-must-be-claimanddomain-domain-or-claim).

### `checkConnection: "emailTrust" must be 'claimAndDomain', 'domain' or 'claim'`

`TypeError`.

**When:** another word.
**Why:** only three policies exist.
**Fix:** see [e-mail trust](guide/oidc-connections.md#e-mail-trust). `'claim'` lets a tenant claim any address.

### `checkConnection: "claims" must be an object`

`TypeError`.

**When:** `claims` is present and is not an object (a string, an array).
**Why:** the field is mistyped.
**Fix:** give `{ email?, emailVerified?, name?, picture? }`, or leave it out.

### `checkConnection: "claims.<key>" is not a claim that can be mapped`

`TypeError`.

**When:** `claims` has a key other than `email`, `emailVerified`, `name`, `picture`.
**Why:** `accountId` is always `sub`; nothing else is mapped.
**Fix:** remove it.

### `checkConnection: "claims.<key>" must not name a protocol claim (...)`

`TypeError`.

**When:** `claims.email`, `claims.name` and the like name one of `sub`, `iss`, `aud`, `azp`, `nonce`, `at_hash`, `acr`, `amr` or `auth_time`.
**Why:** those claims describe the token, not the visitor; mapping one to the e-mail would let a token's own fields speak for the person.
**Fix:** map a claim the provider fills with the person's data (`email`, `mail`, `preferred_username`).

### `checkConnection: "stepUp" must be an object`

`TypeError`.

**When:** `stepUp` is not an object (its `acrValues` and `maxAge` errors read as [`oidcStepUp`'s](#oidcstepup-acrvalues-must-be-a-non-empty-array-of-values-with-no-spaces) with `checkConnection:` in front).
**Why:** the field is mistyped.
**Fix:** give `{ acrValues?, maxAge? }`.

### `checkConnection: "revision" must be a non-empty string or a non-negative integer when given`

`TypeError`.

**When:** `revision` is present and is empty, negative, fractional or of another type. An absent `revision` is fine.
**Why:** it is your own bookkeeping, and `janus-social` does not read it; a malformed one is still refused so the record stays clean.
**Fix:** write a counter or a version string, or leave it out.

### `checkConnection: "requireIssParameter" must be a boolean`

`TypeError`.

**When:** `requireIssParameter` is present and is not `true` or `false`.
**Why:** the field is mistyped (`'true'`, `1`).
**Fix:** write a boolean, or leave it out. See [requiring the `iss` response parameter](guide/oidc-connections.md#requiring-the-iss-response-parameter).

### `"hostedDomain" must be a domain` (`checkConnection` and `google`)

A `TypeError`.

**When:** `checkConnection` (`checkConnection: "hostedDomain" must be a domain`) or `google()` (`google: "hostedDomain" must be a domain`) gets a `hostedDomain` that is not a string holding a bare domain.
**Why:** an empty string, an e-mail address, a URL, a wildcard, a single label or a value with spaces cannot be compared with an ID token's `hd`.
**Fix:** write the domain alone, such as `acme.com`, or leave the field out. See [hosted domain](guide/oidc-connections.md#hosted-domain-google-workspace).

### `checkConnection: "userinfo" must be a boolean`

`TypeError`.

**When:** `userinfo` is present and is not `true` or `false`.
**Why:** the field is mistyped (`'whenMissing'`, `'true'`).
**Fix:** write a boolean, or leave it out. See the [userinfo fallback](guide/oidc-connections.md#userinfo-fallback).

### `checkConnection: "userinfo" cannot be combined with "dpop" (userinfo is called with a bearer token only)`

`TypeError`.

**When:** a record sets `userinfo: true` and `dpop`.
**Why:** the userinfo request is sent with a bearer token only; a DPoP-bound access token would need a proof it does not make.
**Fix:** drop one of the two. See the [userinfo fallback](guide/oidc-connections.md#userinfo-fallback).

### `createMemoryConnections: duplicate id "<id>"`

`TypeError`.

**When:** `createMemoryConnections(records)`.
**Why:** two records share an `id`.
**Fix:** give each connection its own id.

### `createMemoryConnections: the domain "<domain>" belongs to two connections`

`TypeError`.

**When:** `createMemoryConnections(records)`.
**Why:** two records list the same domain, so home-realm discovery could not answer one. Your own table needs the [same refusal](guide/oidc-connections.md#checking-a-record-before-it-is-stored) on write.
**Fix:** keep each domain on one connection.

### `oidcConnections: the options must be an object`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** `oidcConnections()` was called with nothing or a non-object.
**Fix:** `oidcConnections({ source, redirectUri })`.

### `oidcConnections: "source" must have findConnection and findConnectionByDomain`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** the `source` is absent or lacks one of the two methods.
**Fix:** implement both: `findConnection(id)` and `findConnectionByDomain(domain)`, each answering a record or `null`.

### `oidcConnections: "allowUrl" must be a function`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** `allowUrl` is not a function.
**Fix:** `(url: URL) => boolean`; it can only narrow the URL policy.

### `oidcConnections: "cache" must be an object`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** `cache` is not an object.
**Fix:** `{ max?, idleMs? }`.

### `oidcConnections: "cache.max" must be a positive integer`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** `cache.max` (or `cache.idleMs`, named in the message) is zero, negative or fractional.
**Fix:** a whole number of issuers, or of milliseconds.

### `oidcConnections: "clock" must have a now() method`

`TypeError`, at construction.

**When:** `oidcConnections(options)`.
**Why:** `clock` has no `now()`.
**Fix:** pass a `Clock` such as `fixedClock()`, or leave it out. It drives the discovery cache only.

`oidcConnections` also reports `"redirectUri"`, `"fetch"` and `"timeout"` with the [wiring messages above](#where-name-must-be-an-https-url), `<where>` being `oidcConnections`. A `redirectUri` function is checked on what it answers, at `resolve`: the same two `"redirectUri"` messages then leave `social.start` or `social.complete` as a `TypeError`.

### `oidcConnections: the stored connection "<id>" is malformed and is refused`

A process warning (code `JANUS_SOCIAL_CONNECTION_REFUSED`), emitted once per id, next to a `PROVIDER_ERROR`.

**When:** `connections.resolve(id)` read a record from your source.
**Why:** the record fails `checkConnection` (a hand-edited row, a column added in a migration, an old record from before a rule), or its `id` is not the name asked for. The warning names the id, never a value. It repeats only after the record resolved fine once.
**Fix:** run `checkConnection` on the stored row and read the `TypeError`; repair the row. Show the warning with `process.on('warning', (w) => { if (w.code === 'JANUS_SOCIAL_CONNECTION_REFUSED') log(w.message); })`. Validate on your write path so a bad record never reaches the table.

### `the authorization response: the identity provider refused or answered something unusable` with no `cause` (connections)

`PROVIDER_ERROR`, `reason: 'refused'`, before any request to the provider.

**When:** `social.complete` for an OIDC connection.
**Why:** the callback is not this connection's, which is what an [identity provider mix-up](guide/oidc-connections.md#identity-provider-mix-up) looks like. One of:
- `redirectUri` is a function and the callback was not bound: `social.complete` received the raw parameters, or a copy of the bound ones;
- the callback was bound to another connection than the flow's: the response arrived at another connection's callback URL;
- the record has `requireIssParameter: true` and the response carries no `iss`.

**Fix:** in the callback route, pass `connections.callback(id, new URL(request.url).searchParams)` to `social.complete` as it is, `id` being the connection the URL's path names. For `requireIssParameter`, check `connections.advertisesIssParameter({ issuer })`: a provider that sends no `iss` cannot have the field set. A refusal that persists for one visitor only is an attack stopped, not a fault.

```ts
await auth.social.complete({ callback: connections.callback(id, received), flow });
```

### `oidcConnections.callback: the id must be a provider name`

`TypeError`.

**When:** `connections.callback(id, parameters)`.
**Why:** `id` is not a string matching `/^[a-z][a-z0-9-]{0,31}$/`: a missing route parameter, or a path segment a visitor wrote.
**Fix:** answer 404 for a path that names no connection; pass the route's `:id` segment.

### `oidcConnections.callback: callback must be the URLSearchParams of the callback URL`

`TypeError`.

**When:** `connections.callback(id, parameters)`.
**Why:** `parameters` is a string, a `URL` or a plain object.
**Fix:** pass `new URL(request.url).searchParams`.

### `the connection: the identity provider refused or answered something unusable`

`PROVIDER_ERROR`, `reason: 'refused'`, from `resolve`.

**When:** `social.start` or `social.complete` for a connection id.
**Why:** the warning above: the stored record is malformed.
**Fix:** as above. A record your source does not have is not this: that is `SOCIAL_PROVIDER_UNKNOWN`, and a failure of your source propagates as itself.

### `discovery: the identity provider refused or answered something unusable` (connections)

`PROVIDER_ERROR`, `reason: 'refused'`.

**When:** the first sign-in through a connection, and again once an hour; also `connections.advertisesIssParameter({ issuer })`, which reads the same document and throws rather than answer `false`.
**Why:** besides the causes [above](#discovery--authorization-url-the-identity-provider-refused-or-answered-something-unusable): the document's `issuer` is not byte for byte the record's `issuer` (Entra's `common` endpoint publishes `{tenantid}`); a required member is missing; an `_endpoint` or `_uri` member (`jwks_uri`, `op_policy_uri`, `op_tos_uri`…) fails the URL policy (`http`, a private address, credentials); or `id_token_signing_alg_values_supported` lists `none`. The cause names a guard code when the request itself was refused: `url`, `address` (the host resolves to an address that is not public, or the connection reached an address other than the checked ones), `redirect`, `content-type` or `oversize`; `dns` is [`unreachable`](#step-the-identity-provider-could-not-be-reached).
**Fix:** open `<issuer>/.well-known/openid-configuration` from the server and compare. A tenant-specific issuer fixes the Entra case. An internal identity provider is refused on purpose: put it behind a public name, or terminate it elsewhere.

### `the ID token: the identity provider refused or answered something unusable` with `check` in the cause (connections)

`PROVIDER_ERROR`, `reason: 'refused'`, the `cause` is `{ check: '<name>' }`.

**When:** `social.complete` through a connection, after the token response.
**Why:** `check` says which rule the ID token broke, never its content:

- **`alg`**: the header's algorithm is `none`, `HS*`, missing, or not the one the record pins (or not in `RS256`, `PS256`, `ES256`, `EdDSA`; `clavixProvider` with `trustProviderMfa` accepts `ES256` or `EdDSA` only).
- **`iss`**: the token's issuer is not the record's. A tenant-specific issuer, or the wrong connection.
- **`sub`**: absent, empty or over 255 characters.
- **`hd`**: the record sets `hostedDomain` and the token's `hd` claim is missing (a personal Google account), not a string, or another domain. `hd` in the authorization URL is only a hint; this check is what enforces.
  **Fix:** the visitor signs in with a Workspace account of that domain, or the record's `hostedDomain` is wrong (it must be the primary domain Google puts in `hd`, as written in lowercase ASCII).
- **`azp`**: present and not the client id, or absent while `aud` lists several audiences.
- **`iat`**: absent, or more than 30 seconds in the future: the server's clock is ahead of the provider's.
- **`at_hash`**: present and not the hash of the access token.
- A signature that does not verify, an unknown `kid` (the key set is refetched only if the kept one is 60 s old or more, so a key rotated seconds ago may fail once), a wrong `aud`, `nonce`, `exp` or `nbf`: the cause is oauth4webapi's, with no `check`.
- A fixed `stepUp` the token does not prove is [`SOCIAL_STEP_UP_UNMET`](#social_step_up_unmet-from-oidcstepup).

**Fix:** check `iss` against the record, sync the server's clock (NTP), retry after a rotation, and pin `client.idTokenSignedResponseAlg` to what the provider signs with.

### `the userinfo request: the identity provider refused or answered something unusable` (connections)

`PROVIDER_ERROR`, `reason: 'refused'`, or `'unreachable'` when the endpoint could not be reached. Only for a record with `userinfo: true`.

**When:** `social.complete`, after the ID token was accepted.
**Why:** the discovery document has no `userinfo_endpoint`; the token response is not a bearer one (a DPoP-bound access token); the endpoint answered an error status (a 401 for a token it does not accept, a 5xx), something that is not a JSON object (a signed `application/jwt` answer is not supported), or a `sub` that is missing or differs from the ID token's (nothing is merged then, by design); or the request was refused by the URL guard or timed out. The cause names only the class and code, never the access token or the answer.
**Fix:** open `<issuer>/.well-known/openid-configuration` and check `userinfo_endpoint`; check the connection asks the scopes that endpoint needs (`openid` plus `email` or `profile`); for a provider with no userinfo endpoint, unset `userinfo` and map the claims the ID token carries. A `sub` mismatch that persists for one visitor is an attack or a misconfigured provider, not something to work around.

### `EMAIL_UNVERIFIED` or `EMAIL_NOT_VERIFIED_FOR_LINK` after an OIDC connection sign-in

Core codes.

**When:** a sign-in or sign-up through a connection whose provider returned an e-mail.
**Why:** the e-mail is returned but never vouched for: it is outside the record's `domains`, or the provider sent no `email_verified` under `'claimAndDomain'` (Entra ID sends none), or the ID token has no `email` at all (no userinfo fallback in this version).
**Fix:** add the customer's domain, use `emailTrust: 'domain'` for providers with no `email_verified`, and make the provider put `email` in the ID token (scope `email`, optional claim at Entra).

---

## At the provider's page

### `redirect_uri_mismatch` (or the provider's own words)

**When:** the visitor lands on an error page of Google, GitHub or Microsoft (`AADSTS50011`) instead of the sign-in.
**Why:** `redirectUri` is not one of the URIs registered with the app, byte for byte: scheme, host, port, path, trailing slash. Typical causes are `http` versus `https`, `www.`, a development port, a trailing `/`.
**Fix:** register the exact string the code passes, in the provider's console (see [Google](guide/google.md#register-the-app), [GitHub](guide/github.md#register-the-app), [Microsoft](guide/microsoft.md#register-the-app)), and make that path the route that calls `social.complete`.

---

## After the sign-in

### `EMAIL_UNVERIFIED` after a provider sign-in

`SocialError`, 403, from `social.complete`.

**When:** a stranger signs in with the provider and nobody is created, or an existing user's e-mail is not linked (`EMAIL_NOT_VERIFIED_FOR_LINK`).
**Why:** the ID token's `email_verified` is not `true`. `clavixProvider` hands the address to the core as `emailVerified: false` and the core decides; the message carries no e-mail.
**Fix:** the user verifies the address in the provider, then signs in again. A token with no `email` at all still signs in, with `email: null`, and links by `sub` only.

### Second factor still asked after a provider sign-in

No error: `social.complete` answers `secondFactor` for a user who has an active second factor.

**Why:** the core skips its challenge only when all of these hold:

- `trustProviderMfa` is `true` (the default is off);
- the ID token shows a second factor: an `acr` of `urn:clavix:acr:mfa` or `phr`, or an `amr` holding `mfa` (a first factor alone, `urn:clavix:acr:1fa`, grants nothing; an `otp` on its own is one factor, and the provider reports an e-mailed code as `email`);
- its `auth_time` is present and within `mfaMaxAge` seconds (12 hours by default), so a stale or undated proof is challenged;
- the sign-in goes through a link that already existed: the first link by e-mail is always challenged.

**Fix:** turn `trustProviderMfa` on, ask for the level at sign-in (`social.start({ stepUp: { acrValues: ['urn:clavix:acr:mfa'] } })`), raise `mfaMaxAge` if 12 hours is too short for you, and make sure `@softistx/janus` has `satisfiesSecondFactor`. The next sign-in then skips the challenge. See [Sign in with your OpenID provider](guide/clavix.md#skipping-your-second-factor).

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

## Command

### `clavix-export: …`

**When:** you run `bunx clavix-export <file>` and it exits `1` (or `2`, which prints the usage).

**Why, by message:**

- `MONGO_URL is not set`: the Mongo URL comes from the environment (the variable `--mongo-env` names). Set it.
- `install @softistx/janus-mongo, @softistx/mongo and mongodb next to @softistx/janus-social`: the optional peers are missing. `bun add @softistx/janus-mongo @softistx/mongo mongodb`.
- `the output file already exists: not overwritten`: the file is created with `wx` and never replaced. Choose another path or delete the old file yourself.
- `the output file cannot be created (<code>)`: the directory is missing or not writable (`ENOENT`, `EACCES`).
- `the MFA report file already exists: not overwritten` (or `cannot be created`): `--mfa-report` follows the output file's rules. Choose another path or delete the old file.
- A non-zero "with a second factor" count: not an error. Those users enrol again in Clavix and sign in with a password alone until then: require a second factor on the tenant before the import, and use `--mfa-report` to tell them.
- `clavix-export: failed`: any other error (connection, a store failure). The driver's text is never printed, since it can carry the connection string. Call `createMongoStores(db).users.listUsers` from a script of your own to see the cause.

**Fix:** as above. A failed run removes its partial file, so run it again.
