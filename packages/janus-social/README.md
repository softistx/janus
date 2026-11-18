# @softistx/janus-social

Social sign-in providers for [`@softistx/janus`](https://github.com/softistx/nxgt-janus/tree/develop/packages/janus),
on [oauth4webapi](https://github.com/panva/oauth4webapi): presets for Google, GitHub,
Microsoft and OpenID Connect with a step-up, and providers of your own for any OpenID Connect or OAuth 2.0
identity provider. `@softistx/janus` owns the flow (the secret, the cookie, the
links, the sessions); this package only talks to the identity provider.

> Replace what is written with `example.com` (the origins and paths) with your
> own, and the `process.env` values with your app registration's: each snippet
> below says so where a value is yours.

```ts
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { github, google, microsoft } from '@softistx/janus-social';
import { z } from 'zod';

const callback = (provider: string) => `https://app.example.com/auth/${provider}/callback`; // yours: the route that calls social.complete

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(), // tests only: use a database store in production
	hasher: scryptHasher(),
	social: {
		providers: {
			google: google({
				clientId: process.env.GOOGLE_CLIENT_ID!,
				clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
				redirectUri: callback('google'),
			}),
			github: github({
				clientId: process.env.GITHUB_CLIENT_ID!,
				clientSecret: process.env.GITHUB_CLIENT_SECRET!,
				redirectUri: callback('github'),
			}),
			microsoft: microsoft({
				clientId: process.env.MICROSOFT_CLIENT_ID!,
				clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
				redirectUri: callback('microsoft'),
			}),
		},
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});
```

The glue is the core's two calls, one in the route that sends the visitor away,
one in the callback (the cookie, the errors and the sessions are in the
[core guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/social.md)):

```ts
const start = await auth.social.start({ provider: 'google', returnTo: '/dashboard' });
// 302 to start.url, with the header set-cookie: start.setCookie

const done = await auth.social.complete({ callback: new URL(request.url).searchParams, flow }); // flow: the cookie's value
// done.status === 'signedIn': send done.token in the session cookie
```

## Install

The package is private, on the owner's registry `npm.softistx.com`. Point the scope at it
in `bunfig.toml` (`NPM_REGISTRY_TOKEN` is the registry's read token, the org
secret `NPM_REGISTRY_TOKEN` in CI, see
[Installing `@softistx` packages](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages)):

```toml
[install.scopes]
"@softistx" = { url = "https://npm.softistx.com/", token = "$NPM_REGISTRY_TOKEN" }
```

```sh
bun add @softistx/janus-social @softistx/janus
bun add -d typescript
```

Two peers are required: `@softistx/janus` (the exact range is in
`peerDependencies`) and `typescript` (6 or 7). `oauth4webapi` is a dependency:
you do not install it. `@softistx/janus` is a **peer**, so one copy of it defines
`SocialError`. The package expects `"moduleResolution": "bundler"`.

## API

One entry point, `@softistx/janus-social`. Every function answers the core's
`SocialProvider` and is called once, at wiring.

| Export | What it asks for | What the account is |
| --- | --- | --- |
| `google(options)` | `clientId`, `clientSecret`, `redirectUri`, optional `hostedDomain`, `fetch`, `timeout` | `sub`; the e-mail counts when `email_verified` is true |
| `github(options)` | `clientId`, `clientSecret`, `redirectUri`, optional `fetch`, `timeout` | the numeric user id; the e-mail is the primary address, and only when GitHub says it is verified |
| `microsoft(options)` | the same, and optional `tenant` | `sub` (pairwise per app registration); the e-mail counts when the `xms_edov` claim is `true` |
| `oidcStepUp(options)` | the credentials, the tenant's `issuer`, optional `acrValues`, `maxAge`, `pushedAuthorization`, `dpop` | `sub`; the e-mail counts when `email_verified` is true; with `acrValues` or `maxAge`, the ID token's `acr` and `auth_time` must prove them |
| `oidcProvider(options)` | the credentials, an `issuer`, optional `scopes`, `pushedAuthorization`, `dpop` | `sub`; the e-mail counts when `email_verified` is true |
| `oauth2Provider(options)` | the credentials, `authorizationEndpoint`, `tokenEndpoint`, `scopes`, `identity`, optional `clientAuthentication` | whatever your `identity` callback answers |
| `checkConnection(record)`, `createMemoryConnections(records)`, types `OidcConnection`, `ConnectionSource`, `ConnectionClient`, `ConnectionAlgorithm`, `EmailTrust`, `ClaimNames`, and the list `CONNECTION_ALGORITHMS` | the record of an upstream OIDC connection (`id`, `issuer`, `client`, `domains`, `revision`, optional `emailTrust`, `claims`, `stepUp`), the read-only source port (`findConnection`, `findConnectionByDomain`; `null` is absent, a throw is a failure) | the building block of the coming `oidcConnections`; nothing signs anyone in with it yet. `checkConnection` is for your admin write path: it throws one `TypeError` listing every problem, never a secret; it refuses an unknown key, a malformed domain (empty or over-long label, `_`, an IP literal) and an issuer that is not written canonically (lowercase scheme and host, no empty, `.` or `..` segment) |

```ts
import type {
	OidcStepUpOptions, GithubOptions, GoogleOptions, MicrosoftOptions, OAuth2Identity,
	OAuth2ProviderOptions, OidcProviderOptions, ProviderCredentials, SocialFetch,
	DpopAlgorithm, OidcSecurityOptions,
} from '@softistx/janus-social';

interface ProviderCredentials {
	readonly clientId: string;
	readonly clientSecret: string;
	readonly redirectUri: string; // https, or http on localhost / 127.0.0.1 / [::1]
	readonly fetch?: SocialFetch; // replaces the global fetch for every request to the provider
	readonly timeout?: number; // ms each request may take, 10000 when absent
}
```

- **Redirect URI.** It must be `https`, or `http` on a loopback host while you
  develop, and it must be the callback registered with the identity provider.
- **The flow.** Authorization code with PKCE `S256`, `state` always, and a
  `nonce` for OpenID Connect providers. The core mints all three; the package
  puts them in the URL and checks them on the way back.
- **Scopes.** Google and Microsoft ask for `openid email profile`; GitHub for
  `read:user user:email`. `oidcProvider` asks for `['openid', 'email', 'profile']`
  or the `scopes` you give, and adds `openid` when it is missing. `oauth2Provider`
  asks for exactly the `scopes` you give.
- **Tenant** (`microsoft`): `'common'` (the default), `'organizations'`,
  `'consumers'`, a tenant id (a GUID) or a verified domain.
- **`hostedDomain`** (`google`): only accounts of that Google Workspace domain.
- **`acrValues`, `maxAge`** (`oidcStepUp`, `clavix`): a fixed step-up. Both are sent in the
  authorization request (`acr_values` space-joined, `max_age` in seconds) and
  checked on the ID token: its `acr` must be one of `acrValues`, its `auth_time`
  must be a number within `maxAge` (plus or minus 60 s), else `SOCIAL_STEP_UP_UNMET`.
- **`stepUp` on one flow** (`oidcProvider`, `oidcStepUp`, `clavix`): `social.start({ stepUp: { acrValues, maxAge } })`
  is sent as `acr_values` and `max_age` and the ID token's `acr` and `auth_time` are
  reported for the core to check (`supportsStepUp: true`). With `oidcStepUp`'s fixed values
  both hold. `google` and `microsoft` have `supportsStepUp: false`, `github` and
  `oauth2Provider` none: a flow asking for a step-up through them is refused at `start`.
- **`pushedAuthorization`** (`oidcProvider`, `oidcStepUp`, `clavix`): `'auto'` (the
  default) or `'always'`. `'auto'` pushes the authorization request (RFC 9126)
  when the server's discovery says `require_pushed_authorization_requests: true`;
  `'always'` pushes whenever it lists a `pushed_authorization_request_endpoint`.
  Either fails as `PROVIDER_ERROR` when the server lists no endpoint. The visitor's
  URL then carries only `client_id` and `request_uri`.
- **`dpop`** (`oidcProvider`, `oidcStepUp`, `clavix`): `true` (ES256) or
  `{ algorithm: 'ES256' | 'EdDSA' }`, off when absent. The token request carries
  a DPoP proof (RFC 9449) signed by a fresh, non-extractable key made for that
  exchange; on `use_dpop_nonce` it retries once with the server's nonce.
  See [servers that require PAR or DPoP](docs/guide/par-dpop.md).

  ```ts
  oidcProvider({ ...credentials, issuer,
    dpop: true, pushedAuthorization: 'always' });
  ```
- **`clientAuthentication`** (`oauth2Provider`): `'post'` (default) or `'basic'`.
  `oidcProvider` takes `client_secret_post` when the provider lists it, else basic.
- **Errors.** The package defines no error class. A wiring mistake is a
  `TypeError` that names the option and never its value. A failure during a
  flow is the core's `SocialError` with the code `PROVIDER_ERROR` and a
  `reason` for your logs: `'denied'` (the visitor refused), `'refused'` (the
  provider refused or answered something unusable) or `'unreachable'`. The
  message says the step and the reason, never a URL, a token or what the
  provider wrote; the original failure is the `cause`.

```ts
import { SocialError } from '@softistx/janus';

declare const logger: { warn(entry: object): void };
declare const error: unknown;

if (error instanceof SocialError && error.code === 'PROVIDER_ERROR') {
	logger.warn({ provider: error.provider, reason: error.reason, cause: error.cause });
}
```

Per-provider detail: [Google](docs/guide/google.md), [GitHub](docs/guide/github.md),
[Microsoft](docs/guide/microsoft.md), [OIDC step-up](docs/guide/oidc-step-up.md), [PAR and DPoP](docs/guide/par-dpop.md), [your own provider](docs/guide/custom-providers.md).

### Deprecated

`clavix` and `ClavixOptions` are deprecated aliases of `oidcStepUp` and `OidcStepUpOptions`: the same function and type, kept so nothing breaks. Move to the new names. Wiring errors now read `oidcStepUp: …`, whatever name you call it by.

## Traps

**Every request to the provider has a timeout, 10 seconds by default.** Past it the
request is aborted and the step fails as `PROVIDER_ERROR` with `reason: 'unreachable'`.
Set `timeout` (milliseconds) on the provider to change it. It applies to discovery,
the token request, the JWKS, GitHub's API calls and the `fetch` handed to your
`identity`, each call with its own timeout.

**`redirectUri` must match the registration byte for byte.** Scheme, host, port,
path and trailing slash: the provider answers `redirect_uri_mismatch` (or its
own words) and the flow ends in `PROVIDER_ERROR`.

**The ID token's signature is not verified for the code exchange.** The code goes
to the token endpoint over TLS and OpenID Connect Core 3.1.3.7 lets a client trust
the issuer that answered; oauth4webapi does not verify it either. `iss`, `aud`,
`exp` and `nonce` are checked. Use `fetch` only to reach the provider, never to
point at an untrusted server: there is no option to allow insecure requests.

**Microsoft: add `xms_edov` to the app registration's optional ID-token claims.**
The e-mail counts only when that claim is `true`. Without it every Microsoft
sign-in has an unverified e-mail: sign-up is refused with `EMAIL_UNVERIFIED` and
an existing user is never linked by e-mail.

**Microsoft: the account id is `sub`, pairwise per app registration.** A new
registration means new ids, so the links of the old one no longer match.

**Microsoft has no discovery.** Endpoints are fixed and the issuer is built from
the token's `tid`; a named tenant (`consumers`, `organizations`, a GUID) holds the
account to it.

**GitHub: the e-mail is the primary address and only if verified, else `null`.** A
user with none cannot sign up (`EMAIL_UNVERIFIED`). A GitHub App needs the
"Email addresses" account permission instead of scopes.

**Google: `hostedDomain` is checked on the `hd` claim.** The `hd` request
parameter is only a hint the visitor can edit.

**OIDC step-up: `acrValues` and `maxAge` are checked on the ID token.** The request
parameters are only asked for; a token with no `acr` or `auth_time` is refused
(`SOCIAL_STEP_UP_UNMET`, which replaces the `PROVIDER_ERROR` of earlier versions),
so a tenant that does not return them cannot be used with these options. "Now"
is the server's clock at the exchange, with 60 s of tolerance either way.

**Google and Entra do not honour `acr_values`.** `google()` and `microsoft()` have
`supportsStepUp: false`, so a per-request step-up through them is refused at `start`
with a `TypeError`, before any token: a provider that ignores the request would
otherwise look as if it had stepped up. Use `oidcProvider` or `oidcStepUp` for a tenant
that honours it.

**PAR is automatic only when the server requires it.** A server that merely
supports it keeps getting the URL form unless you set `pushedAuthorization:
'always'`. Google and Microsoft take no option but push when their server requires it;
GitHub and `oauth2Provider` never push.

**DPoP binds the tokens to a key that is dropped.** The key pair lives for one
code exchange: janus-social reads the ID token and drops the tokens, so nothing
needs to persist, and there is no `dpop_jkt` at the authorization request and no
refresh. A server that insists on `dpop_jkt` at PAR cannot be used.

**`oidcProvider` reads ID-token claims only.** There is no userinfo call: the
e-mail needs the `email` scope and a true `email_verified`, or it is `null` or
unverified.

**`oauth2Provider`: your `identity` is the only voucher for the e-mail.** Answer
`emailVerified: true` only for an address the provider says the account holds;
the core links accounts by e-mail on that word.

**Discovery is read once and kept.** A failed read is not kept, the next
sign-in asks again. A changed issuer document is seen after a restart.

**One social account is one link, per instance.** A link is unique per
`(provider, accountId)`: the same Google account cannot be both a customer's and an
admin's sign-in on one `janus()` instance. See the
[core guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/social.md)
for linking.

Each has its symptom in [troubleshooting](docs/troubleshooting.md).

## Documentation

- [Guides](docs/README.md) — one page per provider, and your own
- [Troubleshooting](docs/troubleshooting.md) — by the message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned
- [Social sign-in in `@softistx/janus`](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/social.md) — the flow, the cookie, the cases `complete` decides, linking

## Type safety, counted

**Twenty-nine plausible mistakes, twenty-nine refused at compile time.**
`test/types/presets.ts` holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (each preset as a `SocialProvider` under
`social.providers`, the global `fetch` and a plain function as `fetch`): a
missing secret, a missing `redirectUri`, `oidcProvider` without an `issuer`,
`oidcStepUp` without an `issuer`, `acrValues` on a preset other than `oidcStepUp`,
`oauth2Provider` without `identity`, `hostedDomain` on `github`, `tenant` on
`google`, an `allowInsecureRequests` option, an `identity` that does not say
`emailVerified`, and, for `pushedAuthorization` and `dpop`: an unknown mode,
`dpop: false`, an algorithm other than `ES256` or `EdDSA`, and either option on
`google`, `microsoft`, `github` and `oauth2Provider` (eleven in all).
`test/types/connections.ts` adds eight: five for the OIDC connection record (a missing
`issuer`, the algorithms `none` and `HS256`, an unknown `emailTrust`, and a source
answering `undefined`), and three for `oidcConnections`: a missing `source`, a missing
`redirectUri` and an e-mail given as an object.

## Licence

MIT
