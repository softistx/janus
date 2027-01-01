# Verbs, errors and messages

### What *is* taken from nxgt-data, without discussion

- The shape: **public generic form in `types.ts`, a degenericised mirror
  internally, one cast at the boundary** (`drizzle-meilisearch/src/types.ts`,
  `src/context.ts:13`).
- The verb rules: `define*` describes and touches nothing; `get*`/`bind*`
  attach; `connect*` opens; **`create*` assembles with no I/O and is
  synchronous**.
- The error rules: a refusal at **wiring** time is a bare `TypeError`; a refusal
  at **call** time, on a value that could have come from a request, is a class
  with a `code`. One exception, decided for `@softistx/janus/permissions`: an id
  `grant()` or `revoke()` cannot store — notation characters, a NUL, a lone
  surrogate — is a `TypeError`. A grant writes the application's own ids, so a
  bad one is its bug; the reads a request reaches, `can()` and `list()`, answer
  such an id as an absence instead, and never throw on it.
  A second, decided by the owner on 2026-10-10 for the requests in two steps:
  a second `send()` on what one `prepare` answered is a `TypeError`. The
  count `prepare` made pays for one issue, and a call made twice is the
  application's bug, never a value from a request.
  A third: `signOutEverywhere(user, { issuedBefore })` with an `issuedBefore`
  that is no valid `Date` is a `TypeError` at call time. The cut-off is
  the application's own value, read from its records, and a guess would end
  sessions it did not mean to; nothing is revoked.
  A fourth: `invitations.issue` on an instance with several invitation types
  reads the record back once and throws a `TypeError` when the store did not
  keep its `type`. That is an adapter's defect found at call time, never a
  value from a request, and its message carries no value.
  A fifth: the API key calls that need an optional store capability
  (`create` with `scopes` or `bound`, `list` with `bound`, `listBound` and
  `revokeAllBound` need `bound`; `expiring` and `markExpiryNotified` need `expiryNotice`; `updateOwned` and `rotateOwned` need `update`) throw a
  `TypeError` at call time when the adapter lacks it, before anything is
  written, and `expiring({ within })` with a `within` that is no duration is
  one too. The first is the wiring's defect, the second the application's
  own value, never a value from a request, and neither message carries one.
  A sixth, in `@softistx/janus-oauth`'s DPoP (owner decision D8, 2026-11-15):
  `requiredProofJkt` throws a `TypeError` at call time when a stored client
  requires DPoP-bound access tokens (`dpopBoundAccessTokens`) and the server
  has no `dpop` option. The record and the server are the wiring's, never a
  value from a request, and issuing a bearer token would drop the requirement
  silently; the message names no client id.
  A seventh (owner decision D6): `assertBoundStored`
  (`packages/janus-oauth/src/server/dpop/bound-store.ts`) throws a `TypeError`
  at call time when the store read a DPoP-bound access or refresh token back
  without its `jkt`. That is an adapter's defect found at call time, never a
  value from a request, and a silent downgrade to a bearer token is worse;
  the message carries the store's class name and no value.
  An eighth (owner decision D13, RFC 9396 rich authorization requests): the
  store read-back (`packages/janus-oauth/src/server/authorization-details/stored.ts`)
  throws a `TypeError` at call time when a store read a request, a device
  authorization, a grant, an
  access token or a refresh token back without the `authorizationDetails` just
  written, or with a value that is no list of details. A code is not read
  back: the store has no read that leaves it unspent, and the `consumeOAuthCode`
  conformance case (`codes.authorizationDetailsRoundTrip`) pins its round
  trip instead. Like the seventh it is an adapter's defect found at
  call time, never a value from a request: a store that drops the details
  would turn a transaction-scoped grant into a broader one. The message
  carries the store's class name and no value. An adapter's own decode of
  stored details (`packages/janus-oauth-mongo/src/details-field.ts`) is part
  of the exception: a stored value that is not a JSON list of objects is an
  adapter defect and throws a `TypeError`, not a `StoreFailure`.
  A ninth: `social.resolveProvider` answering anything but a provider or `null`
  (`undefined`, a string, an object without `authorizationUrl` and `exchange`)
  is a `TypeError` at call time (`packages/janus/src/auth/social/find-provider.ts`), and so is a resolved provider whose `federatedAmr` is malformed (a method outside RFC 8176, a non-object table).
  The resolver is the application's own code, never a value from a request,
  and a `SOCIAL_PROVIDER_UNKNOWN` would hide its bug as a visitor's mistake.
  A tenth: a `scopeClaims` function (`@softistx/janus-oidc`) answering anything
  but a table of claim-name lists per scope (`undefined`, `null`, an array, a
  number, a scope mapped to a string) is a `TypeError` at call time
  (`packages/janus-oidc/src/claims/scopes.ts`), because the function is the
  application's own code, never a value from a request. The same package's ID
  Token hook throws a `TypeError` when the provider was wired for another issuer
  than the OAuth server's (`src/id-token/hook.ts`), a wiring mistake that would
  otherwise sign a token with the wrong `iss`.
  An eleventh: the `accessTokens.scopes` and `accessTokens.claims` hooks of
  `@softistx/janus-oauth` answering outside their contract (a result that is
  not an array of strings, a scope that was not granted, a reserved claim) is
  a `TypeError` at call time (`packages/janus-oauth/src/server/access-token-scopes.ts`; the reserved-claims check in `packages/janus-oauth/src/jwt/sign.ts`),
  because the hook is the application's own code, never a value from a request.
  A twelfth: `provider.backchannelLogout` (`@softistx/janus-oidc`) throws a
  `TypeError` at call time for a bad request (an empty `subject` or `sid`,
  `clientIds` not a list of ids: `packages/janus-oidc/src/backchannel/logout.ts`),
  and when called without the `backchannelLogout` option or with no signing
  keys for the issuer (no `tokenResponse` hook made, no `keys` in the request;
  `src/create.ts`): the arguments
  are the application's own values, never a value from a request, and a
  wiring mistake has no visitor to answer.
  A thirteenth: the `amr`, `authenticatedAt` and `at` of `signInProven` and
  `sessions.reauthenticate` throw a `TypeError` at call time when invalid
  (`packages/janus/src/auth/sessions/amr.ts`): they are the proof the
  application itself carries, never a value from a request, and the message
  names the shape, never the value.
  A fourteenth: `grants.undoApproval` of `@softistx/janus-oauth` throws a
  `TypeError` at call time for a receipt that is not one, or whose `previous`
  allows more than its `left`, and over a store without the `undo` capability
  (`packages/janus-oauth/src/server/approval-receipt.ts`, `undo-approval.ts`).
  A receipt is kept by the application on the server, never a value from a
  request, and nothing is written; the message names a member, never its value.
  A fifteenth: `revokeSession` of `@softistx/janus-oauth` throws a `TypeError`
  at call time for an empty `sid`, and over a store without the
  `sessionRevocation` capability (`packages/janus-oauth/src/server/revoke-session.ts`).
  The `sid` is the application's own session id, and nothing is written.
- A message reports a **shape and never a value**, names the call the consumer
  wrote, and **never contains a URI** — a connection string holds a password.
- `process.emitWarning` is the only logging channel. A library does not own
  stdout.
- `*.spec.ts` colocated in `src/`; `test/` holds cross-subject helpers only;
  `test/types/` is typechecked and never run.
