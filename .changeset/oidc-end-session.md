---
"@softistx/janus-oidc": minor
"@softistx/janus-oauth": minor
"@softistx/janus-oauth-mongo": minor
---

RP-Initiated Logout 1.0: `createOidcProvider({ endSession: { endSession, confirm, defaultRedirect } })` adds an `end_session_endpoint` (GET and POST, `<issuer>/end-session` or `paths.endSession`), advertised in discovery only when enabled. An `id_token_hint` signed by the issuer is accepted even when expired; `post_logout_redirect_uri` must be registered exactly for the client, otherwise the answer is a 400 `invalid_request` with no redirect and nothing ended. A missing or invalid hint, a valid hint with several audiences and no `client_id` (`ambiguousClient`), or a session of another user (`otherUser`) goes to your `confirm` hook, with the reason `missingHint`, `invalidHint`, `ambiguousClient` or `otherUser`. `@softistx/janus-oauth` gains `postLogoutRedirectUris` on the client record, `createClient`, dynamic registration (`post_logout_redirect_uris`) and metadata documents, `OAuthServer.client(clientId)` (typed by the new `OAuthClientLookup`), and the conformance case `clients.postLogoutRedirectUrisRoundTrip`; `@softistx/janus-oauth-mongo` stores the field.

**Migration**:

1. Run `syncMongoOAuth(db)` (`syncMongoOAuthPartitioned(db)`) before deploying, or the older `oauthClients` validator refuses `postLogoutRedirectUris` (code 121).
2. `OAuthServer` gains a required `client()`: a fake or mock `OAuthServer` must add `client: async () => null` (or delegate to your store), and a store passes the new conformance case `clients.postLogoutRedirectUrisRoundTrip`.
3. `OAuthClientInfo.postLogoutRedirectUris` is optional (absent means none), so a hand-built `OAuthClientInfo` still compiles.

Nothing else changes for an app that does not set `endSession`. [#1095](https://github.com/softistx/janus/issues/1095)
