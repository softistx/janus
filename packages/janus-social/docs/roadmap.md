# Roadmap

Where `@softistx/janus-social` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **`clavixProvider()`** (in review, not yet published). "Sign in with your OpenID provider" as a preset: the issuer, client id, the path of the secret file (`chmod 600`, read once, never an option value) and the callback. Pushed authorization requests and DPoP are always on, the issuer is `https`, an unverified e-mail is handed to the core as unverified (the core decides), and `trustProviderMfa` (off by default) verifies the ID token's signature and, when the provider reports a second factor within `mfaMaxAge`, records `mfa` in the session's `amr` and has the core skip its own second-factor challenge for a link that already existed. Needs `@softistx/janus` with `satisfiesSecondFactor`. Additive. [#1091](https://github.com/softistx/janus/issues/1091)

## Next

- **GitHub Enterprise Server** — a base URL option on `github()`, for GitHub on your own domain.
- **A userinfo fallback for `oidcProvider`** — read the account from the userinfo endpoint when the ID token carries no `email`, for the single-provider presets (OIDC connections have it). The `sub` must match the ID token's.

## Later

- **Apple** — Sign in with Apple: the `form_post` callback and the client secret that is a signed JWT.
- **Provider tokens** — keep and refresh the provider's access token, to call the provider's API on the user's behalf. Today the access token is used once, to read the account, and dropped. DPoP would then keep its key too, and send `dpop_jkt` at the authorization request.

## Not planned

- **Verifying the ID token's signature for the presets' direct exchange** — the code goes to the token endpoint over TLS and OpenID Connect Core 3.1.3.7 lets the client trust that answer; oauth4webapi does not verify it either. `iss`, `aud`, `exp` and `nonce` are checked. This still holds for the presets and `oidcProvider`; **OIDC connections verify the signature**, always, with asymmetric algorithms only.
- **An option to allow insecure requests** — endpoints carry secrets; `https` only (a loopback `http` redirect URI excepted).

## Shipped

- **A secret file for Google and GitHub.** `google` and `github` take `clientSecretFile` in place of `clientSecret`, with the checks `clavixProvider` makes, and `readSecretFile` is exported. Additive. [#1179](https://github.com/softistx/janus/issues/1179)
- **`clavix-export`.** A command that reads a janus Mongo user store and streams the JSON Lines Clavix's `users:import` reads, with counts and no hash ever printed. Additive: a `bin` and three optional peers. [#1140](https://github.com/softistx/janus/issues/1140)
- **A per-connection Google Workspace check (`hd`).** A record's `hostedDomain` requires the verified ID token's `hd` claim to equal that domain (compared in lowercase ASCII) and sends `hd` as the authorization hint: a personal Google account no longer signs in through a tenant's connection. `hd` is read from the ID token only, never from userinfo. Additive: a record carrying `hostedDomain` was refused as an unknown field before. [#921](https://github.com/softistx/janus/issues/921)
- **A userinfo fallback for OIDC connections.** A record's `userinfo: true` reads the issuer's userinfo endpoint through the guarded fetch after the ID token is verified, requires its `sub` to equal the ID token's, and fills only the mapped claims the ID token lacks (the ID token wins). A missing endpoint, a DPoP-bound token or a failing endpoint is `PROVIDER_ERROR`, never a silent skip. Additive: a record carrying `userinfo` was refused as an unknown field before. [#920](https://github.com/softistx/janus/issues/920)
- **OIDC connections connect to the address that was checked.** A connection's host is resolved once and its requests go only to the addresses that passed the URL policy, with the name kept for TLS and `Host`: a DNS-rebinding server no longer reaches a private address. A `fetch` you pass, or an HTTPS proxy in the environment, is not pinned. [#976](https://github.com/softistx/janus/issues/976)
- **OIDC connections resist an identity provider mix-up.** `oidcConnections` takes `redirectUri` as a function, for a callback URL per connection, and `connections.callback(id, parameters)` binds a callback to the connection its URL names: a response that arrives at one connection's callback is never redeemed at another's provider. A record's `requireIssParameter` refuses a response without the RFC 9207 `iss` parameter, and `connections.advertisesIssParameter({ issuer })` says whether a provider advertises it. [#975](https://github.com/softistx/janus/issues/975)
- **Domain helpers exported.** `domainOfEmail(address)` and `normalizeDomain(value)`, the normaliser `oidcConnections().forEmail` matches with, are exported so your own domain rules agree with it. [#945](https://github.com/softistx/janus/issues/945)
- **The deprecated step-up alias is removed.** The old alias of `oidcStepUp()` and its options type are gone; use `oidcStepUp` and `OidcStepUpOptions`.
- **OIDC connections at runtime, v0.6.0.** `oidcConnections({ source, redirectUri })` turns identity providers stored in your database into providers for `social.resolveProvider`: add, edit or drop a tenant's OpenID Connect connection with no restart. The ID token's signature is verified; the e-mail is trusted by `emailTrust` (`'claimAndDomain'` by default) against the connection's verified `domains`; claim names are mapped per record; `forEmail` finds a company's sign-in from an e-mail address; `checkConnection` validates a record on your write path; every URL a tenant names goes through an https-only, public-address policy; discovery and signing keys are cached per issuer. `createMemoryConnections` is a reference source for specs. Needs `@softistx/janus` with `social.resolveProvider`. [#509](https://github.com/softistx/janus/issues/509)
- **The first release, v0.1.0.** `google()`, `github()` and `microsoft()`; `oidcProvider()` for any OpenID Connect provider and `oauth2Provider()` for a plain OAuth 2.0 one; PKCE `S256`, `state` and `nonce`; Google `hostedDomain`; Microsoft tenants and the `xms_edov` e-mail rule; `PROVIDER_ERROR` with a `reason` for logs.
- **`oidcStepUp()`, v0.2.0.** A preset for an OpenID Connect tenant, by its `issuer`, with an optional fixed step-up: `acrValues` and `maxAge` are sent as `acr_values` and `max_age`, and the sign-in is refused unless the ID token's `acr` and `auth_time` prove them.
- **Pushed authorization requests and DPoP for OpenID Connect providers.** `oidcProvider()` and `oidcStepUp()` take `pushedAuthorization` (`'auto'` pushes when the server requires it, `'always'`) and `dpop` (`true` or `{ algorithm }`): the request is pushed to the server's endpoint, and the token request carries a DPoP proof with a single nonce retry. [#856](https://github.com/softistx/janus/issues/856)
- **Step-up per request, v0.5.0.** `social.start` / `social.link` take `stepUp` (`acr_values`, `max_age`): `oidcProvider` and `oidcStepUp` send it (PAR included) and report the ID token's `acr` and `auth_time`, the core checks them; `google` and `microsoft` do not support it. `oidcStepUp`'s fixed-value refusal is now `SOCIAL_STEP_UP_UNMET`, with the core's 60 s tolerance both ways. [#643](https://github.com/softistx/janus/issues/643)
