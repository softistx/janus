# @softistx/janus-social

Social sign-in providers for [`@softistx/janus`](https://github.com/softistx/janus/tree/develop/packages/janus),
on [oauth4webapi](https://github.com/panva/oauth4webapi): presets for Google, GitHub,
Microsoft, a ready-made OpenID provider preset and OpenID Connect with a step-up, and providers of your own for any OpenID Connect or OAuth 2.0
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
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)):

```ts
const start = await auth.social.start({ provider: 'google', returnTo: '/dashboard' });
// 302 to start.url, with the header set-cookie: start.setCookie

const done = await auth.social.complete({ callback: new URL(request.url).searchParams, flow }); // flow: the cookie's value
// done.status === 'signedIn': send done.token in the session cookie
```

## Install

Public on npmjs:

```sh
bun add @softistx/janus-social @softistx/janus
bun add -d typescript
```

Two peers are required: `@softistx/janus` (the exact range is in
`peerDependencies`) and `typescript` (6 or 7). `oauth4webapi` is a dependency:
you do not install it. `@softistx/janus` is a **peer**, so one copy of it defines
`SocialError`. `@softistx/janus-mongo`, `@softistx/mongo` and `mongodb` are optional peers, needed only by the `clavix-export` command (`mongodb` 7 or 8; 8 needs `@softistx/mongo` 0.36.0 or later). Its types resolve under `"moduleResolution": "bundler"` and `"nodenext"`.

## Export users for Clavix

The package ships a `clavix-export` command that reads a janus Mongo user store
and writes the JSON Lines Clavix's `users:import` reads (id kept when it is a UUID v7, e-mail,
verified flag, name, and the password hash when Clavix accepts it: scrypt, argon2 or bcrypt), streaming, with counts only on stdout:

```sh
MONGO_URL=mongodb://db.internal:27017/app bunx clavix-export users.jsonl
```

**A second factor does not travel**: Clavix's `users:import` cannot carry a
janus TOTP over, so those users sign in with a password alone until they enrol
again, unless the tenant requires a second factor (require it first). The
summary counts them ("N with a second factor"), and `--mfa-report <file>`
writes their `externalId`s, one a line, no secret.

It needs `@softistx/janus-mongo`, `@softistx/mongo` and `mongodb` (optional
peers). Options and output: [the guide](docs/guide/clavix-export.md).

## API

One entry point, `@softistx/janus-social`. Every function answers the core's
`SocialProvider` and is called once, at wiring.

| Export | What it asks for | What the account is |
| --- | --- | --- |
| `google(options)` | `clientId`, `clientSecret` or `clientSecretFile` (a path), `redirectUri`, optional `hostedDomain`, `fetch`, `timeout` | `sub`; the e-mail counts when `email_verified` is true |
| `github(options)` | `clientId`, `clientSecret` or `clientSecretFile` (a path), `redirectUri`, optional `fetch`, `timeout` | the numeric user id; the e-mail is the primary address, and only when GitHub says it is verified |
| `microsoft(options)` | the same, and optional `tenant` | `sub` (pairwise per app registration); the e-mail counts when the `xms_edov` claim is `true` |
| `oidcStepUp(options)` | the credentials, the tenant's `issuer`, optional `acrValues`, `maxAge`, `federatedAmr`, `pushedAuthorization`, `dpop` | `sub`; the e-mail counts when `email_verified` is true; with `acrValues` or `maxAge`, the ID token's `acr` and `auth_time` must prove them |
| `clavixProvider(options)` | `issuer`, `clientId`, `clientSecretFile` (a path, never the secret), `redirectUri`, optional `scopes`, `trustProviderMfa`, `mfaMaxAge`, `fetch`, `timeout` | `sub`; pushed authorization requests and DPoP always on; an unverified e-mail is handed to the core as `emailVerified: false`; with `trustProviderMfa`, the ID token's signature is verified and a second factor in its `acr` / `amr`, with an `auth_time` within `mfaMaxAge` (12 h), records `mfa` in the session's `amr` and skips the core's challenge for an existing link |
| `oidcProvider(options)` | the credentials, an `issuer`, optional `scopes`, `federatedAmr`, `pushedAuthorization`, `dpop` | `sub`; the e-mail counts when `email_verified` is true; `federatedAmr` maps its `acr` / `amr` into the session's `amr` |
| `oauth2Provider(options)` | the credentials, `authorizationEndpoint`, `tokenEndpoint`, `scopes`, `identity`, optional `clientAuthentication` | whatever your `identity` callback answers |
| `oidcConnections(options)` | the `source` (a `ConnectionSource`), `redirectUri` (a string, or a function of the record for a URL per connection), optional `fetch` (when absent, requests connect only to the addresses the URL guard checked), `timeout`, `allowUrl` (an `AllowUrl`), `cache` (an `IssuerCacheSetting`), `clock`, `resolveHost` (a `ResolveHost`, for specs) | `{ resolve, forEmail, callback, advertisesIssParameter }`: `callback(id, parameters)` binds a callback to the connection its URL names and `advertisesIssParameter({ issuer })` reads whether the provider advertises the RFC 9207 `iss` parameter, both against an [identity provider mix-up](docs/guide/oidc-connections.md#identity-provider-mix-up); `resolve(name)` answers a provider built from the stored record (`null` when absent), for `social.resolveProvider`; `forEmail(email)` is home-realm discovery (the connection id owning the address's domain, or `null`); nothing is kept per connection. The account is `sub`; the e-mail counts per the record's `emailTrust`; the ID token's signature is always verified. The helpers `domainOfEmail(address)` and `normalizeDomain(value)` (the normaliser `forEmail` uses, `string | null`) are exported so your own domain rules match it. The types `OidcConnection`, `ConnectionSource`, `ConnectionClient`, `ConnectionAlgorithm`, `EmailTrust`, `ClaimNames`, `OidcConnections`, `OidcConnectionsOptions`, `AllowUrl`, `ResolveHost` and `IssuerCacheSetting` are exported too |
| `checkConnection(record)` | an `OidcConnection` (`id`, `issuer`, `client`, `domains`, optional `revision`, `emailTrust`, `scopes`, `claims`, `stepUp`, `pushedAuthorization`, `dpop`, `requireIssParameter`, `userinfo`, `hostedDomain`) | the record, normalised. For your admin write path: it throws one `TypeError` listing every problem, never a secret; it refuses an unknown key, a malformed domain (empty or over-long label, a character outside `a-z`, `0-9` and `-`, an IP literal) and an issuer that is not written canonically (lowercase scheme and host, no empty, `.` or `..` segment) |
| `createMemoryConnections(records)`, types `ConnectionSource`, `OidcConnection`, `ConnectionClient`, `ConnectionAlgorithm`, `EmailTrust`, `ClaimNames`, `OidcConnections`, `OidcConnectionsOptions`, and the list `CONNECTION_ALGORITHMS` | the records; the read-only port (`findConnection`, `findConnectionByDomain`; `null` is absent, a throw is a failure) | a reference source for specs and examples; you implement the port over your own table |
| `readSecretFile(where, name, path)` | the path of a file holding a secret; `where` and `name` word its refusals | the trimmed content, after the checks `clientSecretFile` makes: a regular file, mode `0400` or `0600`, owned by the process's user, not empty |

```ts
import type {
	OidcStepUpOptions, GithubOptions, GoogleOptions, MicrosoftOptions, OAuth2Identity,
	OAuth2ProviderOptions, OidcProviderOptions, ProviderCredentials, SocialFetch,
	DpopAlgorithm, OidcSecurityOptions, SecretSource,
} from '@softistx/janus-social';

interface ProviderCredentials {
	readonly clientId: string;
	readonly clientSecret: string;
	readonly redirectUri: string; // https, or http on localhost / 127.0.0.1 / [::1]
	readonly fetch?: SocialFetch; // replaces the global fetch for every request to the provider
	readonly timeout?: number; // ms each request may take, 10000 when absent
}
```

`google` and `github` take `SecretSource<GoogleOptions>` and
`SecretSource<GithubOptions>`: the options above, or the same with
`clientSecretFile` in place of `clientSecret`. Never both.

- **Client secret file.** With `clientSecretFile`, `google` and `github` read the
  secret once, when the provider is built, as `clavixProvider` does: a regular
  file only its owner can access (`chmod 600` or `0400`), owned by the process's
  user, not empty, a symbolic link followed. `readSecretFile` is the same reader
  for the options of `oidcProvider`, `oauth2Provider` or anything of yours.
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
- **`acrValues`, `maxAge`** (`oidcStepUp`): a fixed step-up. Both are sent in the
  authorization request (`acr_values` space-joined, `max_age` in seconds) and
  checked on the ID token: its `acr` must be one of `acrValues`, its `auth_time`
  must be a number within `maxAge` (plus or minus 60 s), else `SOCIAL_STEP_UP_UNMET`.
- **`stepUp` on one flow** (`oidcProvider`, `oidcStepUp`): `social.start({ stepUp: { acrValues, maxAge } })`
  is sent as `acr_values` and `max_age` and the ID token's `acr` and `auth_time` are
  reported for the core to check (`supportsStepUp: true`). With `oidcStepUp`'s fixed values
  both hold. `google` and `microsoft` have `supportsStepUp: false`, `github` and
  `oauth2Provider` none: a flow asking for a step-up through them is refused at `start`.
- **`pushedAuthorization`** (`oidcProvider`, `oidcStepUp`): `'auto'` (the
  default) or `'always'`. `'auto'` pushes the authorization request (RFC 9126)
  when the server's discovery says `require_pushed_authorization_requests: true`;
  `'always'` pushes whenever it lists a `pushed_authorization_request_endpoint`.
  Either fails as `PROVIDER_ERROR` when the server lists no endpoint. The visitor's
  URL then carries only `client_id` and `request_uri`.
- **`dpop`** (`oidcProvider`, `oidcStepUp`): `true` (ES256) or
  `{ algorithm: 'ES256' | 'EdDSA' }`, off when absent. The token request carries
  a DPoP proof (RFC 9449) signed by a fresh, non-extractable key made for that
  exchange; on `use_dpop_nonce` it retries once with the server's nonce.
  See [servers that require PAR or DPoP](docs/guide/par-dpop.md).

  ```ts
  oidcProvider({ ...credentials, issuer,
    dpop: true, pushedAuthorization: 'always' });
  ```
- **`clavixProvider`**: the "sign in with your OpenID provider" preset: the issuer, the client, the secret's
  file and the callback. It is `oidcStepUp`'s engine with `pushedAuthorization: 'always'`
  and `dpop: true` fixed, `https` for the issuer, and the secret read once from a file only
  its owner can access (`chmod 600`). An `email` that `email_verified` does not vouch for
  is handed to the core as `emailVerified: false`, and the core's `EMAIL_UNVERIFIED` decides.
  `scopes` default to `openid email profile` and `timeout` to 10 seconds.
  `trustProviderMfa: true` verifies the ID token's signature and, when its `acr` is
  `urn:clavix:acr:mfa` or `phr`, or its `amr` holds `mfa`, and its `auth_time` is within
  `mfaMaxAge` seconds (12 hours by default, sent as `max_age`), records `mfa` in the session's
  `amr` and has the core skip its own second-factor challenge for a link that already
  existed (it needs `@softistx/janus` with `satisfiesSecondFactor`); off by default.
  The secret file must belong to the process's user, with mode `0400` or `0600` (no group or
  other bit); a symbolic link is followed and its target is the file checked. See [Sign in with your OpenID provider](docs/guide/clavix.md).

  ```ts
  clavixProvider({
    issuer: 'https://idp.example.com', // yours: the tenant's issuer
    clientId: 'your-client-id', // yours: from the client you registered
    clientSecretFile: '/run/secrets/idp_client_secret', // yours: mode 0400 or 0600
    redirectUri: 'https://app.example.com/auth/idp/callback', // yours
    // trustProviderMfa: true, // optional: skip your own second factor when the provider asked for one
  });
  ```

Validate every record on your admin write path with `checkConnection(record)`.

## Traps

**Every request to the provider has a timeout, 10 seconds by default.** Past it the
request is aborted and the step fails as `PROVIDER_ERROR` with `reason: 'unreachable'`.
Set `timeout` (milliseconds) on the provider to change it. It applies to discovery,
the token request, the JWKS, GitHub's API calls and the `fetch` handed to your
`identity`, each call with its own timeout.

**`trustProviderMfa` trusts the issuer's signed word; pair it with `maxAge` for a fresh second factor.**
It skips your own second factor for a sign-in whose ID token shows one, so turn it on only for an
issuer whose operators you trust, and start the flow with `stepUp: { maxAge }` when the factor must be recent.

**`redirectUri` must match the registration byte for byte.** Scheme, host, port,
path and trailing slash: the provider answers `redirect_uri_mismatch` (or its
own words) and the flow ends in `PROVIDER_ERROR`.

**The presets do not verify the ID token's signature; OIDC connections do, and so does `clavixProvider` with `trustProviderMfa`.** For the
presets the code goes to the token endpoint over TLS and OpenID Connect Core 3.1.3.7
lets a client trust the issuer that answered; oauth4webapi does not verify it either. `iss`, `aud`,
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

**`oidcProvider` reads ID-token claims only.** There is no userinfo call (OIDC
connections have the opt-in `userinfo` field, see below): the e-mail needs the
`email` scope and a true `email_verified`, or it is `null` or unverified.

**`oauth2Provider`: your `identity` is the only voucher for the e-mail.** Answer
`emailVerified: true` only for an address the provider says the account holds;
the core links accounts by e-mail on that word.

**Discovery is read once and kept.** A failed read is not kept, the next
sign-in asks again. A changed issuer document is seen after a restart.

**OIDC connections: one redirect URI for every connection allows a mix-up.** A hostile
customer's identity provider can have another connection's code posted to its own token
endpoint, unless the honest provider sends `iss` (RFC 9207). Give `redirectUri` as a
function (a URL per connection) and bind the callback with `connections.callback(id, parameters)`,
and set `requireIssParameter: true` on a record whose provider sends `iss`
([guide](docs/guide/oidc-connections.md#identity-provider-mix-up)).

**OIDC connections: userinfo is opt-in and only fills gaps.** `userinfo: true` on a record
reads the issuer's `userinfo_endpoint` (through the guarded fetch) after the ID token is
verified, and fills the mapped claims (`email`, `emailVerified`, `name`, `picture`) and the standard
`given_name`, `family_name` and `locale` the ID token lacks (the e-mail and its verified flag as one pair from one source). The answer's `sub` must equal the ID token's, or the sign-in is refused; a claim
the ID token carries is never replaced; no other claim is read. The identity of every OIDC provider (`oidc`, `google`, `microsoft`, connections) also
carries the optional `givenName`, `familyName` and `locale` (the `given_name`, `family_name` and `locale` claims,
trimmed, left out when absent or blank), which `social.signUp` receives; `github` leaves them out. A provider without a
`userinfo_endpoint`, a DPoP-bound access token or a failing endpoint is `PROVIDER_ERROR`,
never a silent skip ([guide](docs/guide/oidc-connections.md#userinfo-fallback)).

**OIDC connections: `hd` is a hint; the check is what enforces.** `hostedDomain: 'acme.com'` on a
record sends `hd=acme.com` with the authorization request, which only filters Google's account
chooser (the visitor can edit the URL), and, after the ID token is verified, refuses the sign-in
(`PROVIDER_ERROR`, `reason: 'refused'`, cause `{ check: 'hd' }`) unless its `hd` claim is a string
equal to the domain (compared in lowercase ASCII). `hd` is read from the ID token only, never from
userinfo, and a token with no `hd` (a personal Google account) is refused
([guide](docs/guide/oidc-connections.md#hosted-domain-google-workspace)). `google({ hostedDomain })` uses the same check.

**OIDC connections: the ID token's signature is mandatory, with asymmetric algorithms
only.** It is checked against the issuer's published keys. `none` and the `HS*` family
cannot be written in a record and are refused at runtime (also when the metadata lists
`none`): the failure is `PROVIDER_ERROR` with reason `'refused'`. `client.idTokenSignedResponseAlg`
pins one algorithm; otherwise `RS256`, `PS256`, `ES256` and `EdDSA` are accepted.

**OIDC connections: `emailTrust: 'claim'` is opt-in and dangerous.** A tenant controls its
own `email_verified`, so with `'claim'` an administrator of any tenant can claim any
address and take over the account that holds it. The default, `'claimAndDomain'`, also
needs the address in the connection's `domains`; `'domain'` is for providers that send no
`email_verified`, such as Entra ID.

**OIDC connections: domain uniqueness is your write-side check.** `findConnectionByDomain`
answers exactly one connection; `checkConnection` cannot see your table. Refuse a write
that gives a domain to two connections, and add a domain only after the customer proved
they own it.

**OIDC connections: the URL policy.** Every URL read for a connection must be `https`, with
no credentials and a public host; loopback, private, link-local, metadata, CGNAT,
unique-local and reserved addresses, `localhost` and single-label hosts are refused. The host
is resolved before each request and every address must be public; redirects are refused,
the answer must be JSON and its size is capped. `allowUrl` can only narrow this, never
widen it. The name is resolved once and the request connects only to the addresses that passed
the check, so a DNS-rebinding server (public to the check, private afterwards) is stopped. Two
cases resolve the name a second time and are not pinned: a `fetch` you pass, and an HTTPS proxy
named by `HTTPS_PROXY`. For those, an egress firewall or proxy that denies private ranges is the
answer.

**OIDC connections: `id` and `issuer` never change while accounts are linked.** A link is keyed
by the provider name and `sub`; a record that points the same `id` at another issuer would
hand its accounts to that issuer. A new issuer is a new `id`.

**OIDC connections: a malformed stored record is refused, not guessed.** `resolve` throws
`PROVIDER_ERROR` with reason `'refused'` and emits one process warning per id (code
`JANUS_SOCIAL_CONNECTION_REFUSED`, naming the id and never a value) until the record
resolves again. Listen with `process.on('warning', …)`, and check records with `checkConnection` before storing them.

**OIDC connections: signing keys rotate within minutes, not at once.** The key set is kept per
issuer. A token signed with an unknown `kid` refetches it only when the kept set is 60 seconds
old or more, so a fresh rotation may fail one sign-in; a set 300 seconds old or more is never
used. A revoked key stays trusted for up to 5 minutes.

**OIDC connections: `op_policy_uri` and `op_tos_uri` are vetted too.** Discovery refuses a
document whose `_endpoint` or `_uri` members (those two included) fail the URL policy, so a
tenant cannot point your server at a private address through a metadata field.

**OIDC connections: map `email` only to a claim the identity provider controls.** The mapped
claim becomes the account's e-mail; a claim the visitor can edit at the provider (a free-text
profile field) lets them claim any address. Keep the default `email` unless you know the
provider fills the other one itself.

**OIDC connections: `picture` is any URL the provider sends**, `javascript:` included. Check
the scheme (`https:`) before putting it in an `<img src>` or a link.

**OIDC connections: records are read on every resolve, metadata is cached.** The provider is
built again from the record each time, so an edit or a deletion takes effect at once. Discovery
and the signing keys stay cached by issuer for up to 1 hour.

**One social account is one link, per instance.** A link is unique per
`(provider, accountId)`: the same Google account cannot be both a customer's and an
admin's sign-in on one `janus()` instance. See the
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)
for linking.

Each has its symptom in [troubleshooting](docs/troubleshooting.md).

## Documentation

- [Guides](docs/README.md) — one page per provider, OIDC connections, your own, and the Clavix export
- [Troubleshooting](docs/troubleshooting.md) — by the message you see
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned
- [Social sign-in in `@softistx/janus`](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md) — the flow, the cookie, the cases `complete` decides, linking

## Type safety, counted

**Forty-four plausible mistakes, forty-four refused at compile time.**
`test/types/presets.ts` holds one `@ts-expect-error` per mistake, beside the
wiring that must keep compiling (each preset as a `SocialProvider` under
`social.providers`, the global `fetch` and a plain function as `fetch`): a
missing secret, a missing `redirectUri`, `oidcProvider` without an `issuer`,
`oidcStepUp` without an `issuer`, `acrValues` on a preset other than `oidcStepUp`,
`oauth2Provider` without `identity`, `hostedDomain` on `github`, `tenant` on
`google`, an `allowInsecureRequests` option, an `identity` that does not say
`emailVerified`, both `clientSecret` and `clientSecretFile` on `google` or on
`github`, and, for `pushedAuthorization` and `dpop`: an unknown mode,
`dpop: false`, an algorithm other than `ES256` or `EdDSA`, and either option on
`google`, `microsoft`, `github` and `oauth2Provider` (eleven in all). `clavixProvider` adds six: a `clientSecret` value instead of
`clientSecretFile`, a missing `clientSecretFile`, a missing `redirectUri`, a
`trustProviderMfa` that is not a boolean, and `dpop` or `pushedAuthorization`
passed (both are always on).
`test/types/connections.ts` adds fourteen: eight for the OIDC connection record (a missing
`issuer`, the algorithms `none` and `HS256`, an unknown `emailTrust`, `domains` given as a
string, a `revision` of the wrong type, a `requireIssParameter` given as text, and a source
answering `undefined`), and six for `oidcConnections`: a missing `source`, a missing
`redirectUri`, a `redirectUri` function answering a number, an e-mail given as an object, a `forget` that no longer exists and a `callback`
given the query string instead of its `URLSearchParams`.

## Licence

MIT
