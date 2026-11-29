---
"@softistx/janus-oidc": minor
"@softistx/janus-oauth": minor
"@softistx/janus-oauth-mongo": minor
---

RP-Initiated Logout 1.0: `createOidcProvider({ endSession: { endSession, confirm, defaultRedirect } })` adds an `end_session_endpoint` (GET and POST, `<issuer>/end-session` or `paths.endSession`), advertised in discovery only when enabled. An `id_token_hint` signed by the issuer is accepted even when expired; `post_logout_redirect_uri` must be registered exactly for the client, otherwise the answer is a 400 `invalid_request` with no redirect and nothing ended. A missing or invalid hint, or a session of another user, goes to your `confirm` hook. `@softistx/janus-oauth` gains `postLogoutRedirectUris` on the client record, `createClient`, dynamic registration (`post_logout_redirect_uris`) and metadata documents, `OAuthServer.client(clientId)`, and the conformance case `clients.postLogoutRedirectUrisRoundTrip`; `@softistx/janus-oauth-mongo` stores the field. Additive. [#1095](https://github.com/softistx/janus/issues/1095)
