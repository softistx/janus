# Roadmap

Where `@softistx/janus-social` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **Step-up per request** — `acr_values` and `max_age` on one sign-in rather than the whole provider: `social.start` / `social.link` take `stepUp`, the core binds it into the flow and checks the `acr` and `authTime` the provider reports, and the OIDC presets opt in. The core part is in `@softistx/janus`; the presets follow in this package. [#643](https://github.com/softistx/nxgt-janus/issues/643)

## Next

- **GitHub Enterprise Server** — a base URL option on `github()`, for GitHub on your own domain.
- **OIDC connections at runtime** — create and drop `oidcProvider` connections from stored configuration without a restart, with claim mapping and home-realm discovery by e-mail domain, for enterprise identity providers. [#509](https://github.com/softistx/nxgt-janus/issues/509)
- **A userinfo fallback for `oidcProvider`** — read the account from the userinfo endpoint when the ID token carries no `email`, for providers that keep claims there.

## Later

- **Apple** — Sign in with Apple: the `form_post` callback and the client secret that is a signed JWT.
- **Provider tokens** — keep and refresh the provider's access token, to call the provider's API on the user's behalf. Today the access token is used once, to read the account, and dropped. DPoP would then keep its key too, and send `dpop_jkt` at the authorization request.

## Not planned

- **Verifying the ID token's signature for the direct exchange** — the code goes to the token endpoint over TLS and OpenID Connect Core 3.1.3.7 lets the client trust that answer; oauth4webapi does not verify it either. `iss`, `aud`, `exp` and `nonce` are checked.
- **An option to allow insecure requests** — endpoints carry secrets; `https` only (a loopback `http` redirect URI excepted).

## Shipped

- **The first release, v0.1.0.** `google()`, `github()` and `microsoft()`; `oidcProvider()` for any OpenID Connect provider and `oauth2Provider()` for a plain OAuth 2.0 one; PKCE `S256`, `state` and `nonce`; Google `hostedDomain`; Microsoft tenants and the `xms_edov` e-mail rule; `PROVIDER_ERROR` with a `reason` for logs.
- **`oidcStepUp()`, v0.2.0.** A preset for an OpenID Connect tenant, by its `issuer`, with an optional fixed step-up: `acrValues` and `maxAge` are sent as `acr_values` and `max_age`, and the sign-in is refused unless the ID token's `acr` and `auth_time` prove them.
- **Pushed authorization requests and DPoP for OpenID Connect providers.** `oidcProvider()` and `oidcStepUp()` take `pushedAuthorization` (`'auto'` pushes when the server requires it, `'always'`) and `dpop` (`true` or `{ algorithm }`): the request is pushed to the server's endpoint, and the token request carries a DPoP proof with a single nonce retry. [#856](https://github.com/softistx/nxgt-janus/issues/856)
