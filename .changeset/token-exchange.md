---
"@softistx/janus-oauth": minor
---

The token exchange grant (RFC 8693). `createOAuthServer({ tokenExchange: { policy } })` lets a confidential client that lists `TOKEN_EXCHANGE_GRANT` in its `grantTypes` trade a user's access token (`subject_token`, optionally with an `actor_token` of its own) for a narrower one. Your `policy(context)` answers `{ mode: 'delegation' | 'impersonation', scopes? }` or `null` (`access_denied`) and can only narrow. The new token is for the same user, holds at most the subject token's live scopes and the target resource's, never outlives the subject token, has no refresh token, lives under the subject's grant (revoking the grant, or the exchanging client, closes it) and cannot be exchanged again (an impersonation result included; only a token a client exchanged from its own grant, no different from the one it came from, can be). `delegation` adds `act` to the JWT, to introspection and to `OAuthPrincipal.actor` and `BearerCaller.actor`; the answer carries `issued_token_type`. One DPoP proof per request: a bound subject token and a bound actor token must share its key. Dynamic registration and client metadata documents refuse the URN, and the metadata lists the grant only when `tokenExchange` is set. The memory store's `revokeClientGrants` also closes the tokens a client holds under another client's grant, and a third-party store passes the new conformance cases `tokens.actor` and `grants.revokeClientForeign`. See `docs/guide/token-exchange.md`.

**Type changes that can break a build:**

- `OAuthClientGrantType` gains `'urn:ietf:params:oauth:grant-type:token-exchange'`, and so does the `grantType` of the `tokenResponse` hook context: an exhaustive `switch` over either stops compiling.
- `RESERVED_ACCESS_TOKEN_CLAIMS` gains `act` and `may_act`: an `accessTokens.claims` hook that returns either now throws a `TypeError`.
- `OAuthServer` gains a required `tokenExchange: boolean` (true when the grant is served and listed in the metadata): a test double or wrapper that builds an `OAuthServer` by hand must add it.
- `OAuthTokenResponse` gains an optional `issued_token_type`, and the introspection answer an optional `act`.
- `OAuthPrincipal` and `BearerCaller` gain an optional `actor`, and `OAuthAccessTokenRecord` an optional `actor` (`OAuthTokenActor`, new): a store that rebuilds a record field by field must carry it.
