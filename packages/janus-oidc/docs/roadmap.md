# Roadmap

Where `@softistx/janus-oidc` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

- **Refresh tokens tied to `offline_access`** — OIDC Core §11: a refresh token only when the request asked for the `offline_access` scope, on top of the client's `grantTypes`. Today `@softistx/janus-oauth` decides from `grantTypes` alone. [#799](https://github.com/softistx/janus/issues/799)
- **An end-to-end guide** — a walkthrough with a client library, from discovery to userinfo. [#502](https://github.com/softistx/janus/issues/502)

## Later

Nothing yet.

## Not planned

- **Implicit and hybrid flows** (`id_token` or `token` response types). `janus-oauth` is the authorization-code flow with PKCE only.
- **Request objects and the `claims` request parameter** (`request`, `request_uri`, `claims`). The discovery document says they are not supported.
- **Pairwise subjects.** `sub` is the user id (`subject_types_supported: ['public']`).
- **Session management and front-channel logout.** Out of scope; back-channel logout shipped.
- **Error classes of its own.** A wiring mistake is a `TypeError`; a failure is the underlying error.

## Shipped

- **Clients of a session from its grants** — `@softistx/janus-oauth`'s optional store capability `listGrantsBySid(sid, now)` (memory and MongoDB stores) lists the grants, with their `clientId`, that hold a standing token issued under a session `sid`, so a sign-out derives the `clientIds` for `backchannelLogout({ subject, sid, clientIds })` and clients that require a `sid` are reached. Follow-up of [#1112](https://github.com/softistx/janus/issues/1112). [#1124](https://github.com/softistx/janus/issues/1124)
- **`sid` in ID Tokens** — the ID Token carries the `sid` of the approval (the janus session id of the `Authenticated` given to `approve`, or an explicit `sid`), `sid` is a reserved claim, and discovery publishes `backchannel_logout_session_supported` with back-channel logout, so clients that registered `backchannel_logout_session_required` are reached. [#1112](https://github.com/softistx/janus/issues/1112)
- **Back-channel logout** — `createOidcProvider({ backchannelLogout })` adds `provider.backchannelLogout(oauth, { subject, sid?, clientIds })`: a signed `logout+jwt` token POSTed to each client's registered `backchannel_logout_uri` with a timeout, bounded retries and a per-client result, and `backchannel_logout_supported` in discovery, with an address-guarded transport by default. [#1110](https://github.com/softistx/janus/issues/1110)
- **RP-Initiated Logout** — `createOidcProvider({ endSession })` adds the `end_session_endpoint`: an `id_token_hint` accepted expired, `post_logout_redirect_uris` matched exactly on the client, a `confirm` hook for a missing or invalid hint or another user's session. [#1095](https://github.com/softistx/janus/issues/1095)
- **`scopeClaims` adds to the standard scopes** (next minor) — a `scopeClaims` key naming `profile`, `email`, `address` or `phone` is joined to that scope's standard claims (no duplicates) instead of replacing them, and `STANDARD_SCOPE_CLAIMS` is exported read-only. [#1049](https://github.com/softistx/janus/issues/1049)
- **`scopeClaims` per issuer** (next minor) — `scopeClaims` also takes a function `({ issuer }) => table` (sync or async), so tenants that declare their own claims and the scope releasing each one at run time get them in the ID Token, at userinfo and in `claims_supported`. [#1046](https://github.com/softistx/janus/issues/1046)
- **No ID Token on a client credentials token** (next patch) — with `@softistx/janus-oauth`'s `clientCredentials` on, the `tokenResponse` hook adds no `id_token` to that grant's answer, even when the scopes include `openid`: the token has no user.
- **`acr_values_supported`** — `createOidcProvider({ acrValuesSupported })` publishes the ACR values the application can reach in discovery. With `@softistx/janus-oauth`'s authentication hints (`AuthorizationView.acrValues`, `maxAge`, `prompt`, `loginHint`) the application sees what a client asked for and decides what proof to demand; nothing is enforced by the package. [#892](https://github.com/softistx/janus/issues/892)
- **No ID Token on a token exchange** (0.3.23) — with `@softistx/janus-oauth`'s `tokenExchange` on, the `tokenResponse` hook adds no `id_token` to an exchange answer, even when the new token's scopes include `openid`: the exchanging client never saw the user authenticate. [#507](https://github.com/softistx/janus/issues/507)
- **Userinfo accepts DPoP-bound tokens** (0.3.20) — with `@softistx/janus-oauth`'s `dpop` option on, the userinfo endpoint reads `Authorization: DPoP` with its proof and answers the `DPoP` challenges and `DPoP-Nonce`. [#506](https://github.com/softistx/janus/issues/506)
- **The provider package** (0.1.0, the first publish) — `createOidcProvider`: the ID Token (`nonce`, `at_hash`, `auth_time`, `amr`, `acr`), userinfo by scope, the discovery document, for one issuer or several. [#502](https://github.com/softistx/janus/issues/502), [#557](https://github.com/softistx/janus/issues/557), [#558](https://github.com/softistx/janus/issues/558)
