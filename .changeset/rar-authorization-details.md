---
"@softistx/janus-oauth": minor
---

Rich authorization requests (RFC 9396): a client asks for "pay this amount to this account" with `authorization_details` instead of a scope, the user allows all of it or a part of it, and the token, the resource and introspection carry exactly what was allowed.

- **Declare and opt in.** A resource lists the types it accepts with a Standard Schema (`resources[url].authorizationDetails: { payment: { schema } }`), and a client lists the types it may use (`authorizationDetailsTypes`, never implied). The metadata gains `authorization_details_types_supported`. A resource may offer `scopes: []` when it declares a type.
- **Ask.** `/authorize`, `/par` and `/device_authorization` read the parameter with fixed limits (4 KiB in a URL, 8 KiB elsewhere, 16 details, 8 levels). A refusal is the new error code `invalid_authorization_details`, and a request needs at least one scope or one detail. Prefer `/par`.
- **Consent.** `AuthorizationView.authorizationDetails` and `deviceRequest()` show the validated details: render every one. `approve` and `approveDevice` take `authorizationDetails` to allow a subset (never more, never a changed detail). A re-consent replaces the grant's details and revokes its tokens when it leaves one out; a request that asked for none keeps the standing grant's details.
- **Tokens.** The code and refresh grants take a subset parameter and can only narrow. The `/token` answer, a JWT access token claim and introspection report the details, and `principal.authorizationDetails` and `caller.authorizationDetails` expose them. A token is live while the grant allows a scope or a detail.
- **Token exchange.** The new token inherits the subject's details on the same resource, `tokenExchange.policy` may narrow them (`authorizationDetails` in its answer), and a re-target drops them. The request may not send the parameter.
- **GraphQL.** `OAuthRequest` and `OAuthDeviceRequest` gain `authorizationDetails: String` (a JSON array, `null` when none), and `approveOAuthDeviceRequest` takes an optional selection. `approveOAuthRequest` allows all of them.
- **Stores.** The store port keeps the details (optional `authorizationDetails` on requests, codes, grants, tokens, device authorizations and approved device decisions, and `authorizationDetailsTypes` on clients). The memory store keeps them, `canonicalAuthorizationDetails()` is exported, and a store that drops them is a `TypeError` naming its class, never a silently wider grant.

Migration, from 0.19.x. These are breaking for types only; nothing changes for a server that declares no detail type:

- `OAuthErrorCode` gains `invalid_authorization_details`: an exhaustive `switch` over it stops compiling until it handles the case.
- `RESERVED_ACCESS_TOKEN_CLAIMS` gains `authorization_details`: an `accessTokens.claims` hook that returns it now throws a `TypeError`.
- `AuthorizationView`, `OAuthDeviceRequestView`, `OAuthPrincipal`, `BearerCaller`, `OAuthTokenResponseContext`, `AccessTokenClaimsContext`, `OAuthTokenExchangeSubject` and `OAuthTokenExchangeContext` gain a required `authorizationDetails` (`[]` for none): add it to a hand-built double or test fixture.
- `OAuthServer` gains a required `authorizationDetailsTypes` (`[]` for none): a hand-built server double must add it.
- `OAuthTokenResponse` and the introspection answer gain an optional `authorization_details`; `OAuthTokenExchangePolicy`'s answer gains an optional `authorizationDetails`.
- The store records and `OAuthDeviceDecision` gain optional fields, and the conformance suite gains seven cases: a third-party store must keep the details and pass them, or the server throws a `TypeError` when a request carrying details is read back. `upsertGrant` now replaces a grant's details and removes them when the new grant has none (see `docs/guide/store.md#authorization-details`).
- A `scopes: []` resource is now accepted when it declares a type, and a token holding details alone is live: a resource check that assumed "no scope means no access" must look at `principal.authorizationDetails` too.
- A schema that rewrites a detail's `locations` to anything but the request's resource is now refused (`invalid_authorization_details`), and a schema that answers a value that is not JSON (a `Date`, a `Map`, a class instance, a bigint) is a `TypeError` naming its type. Only plain objects pass: an object from another realm (a `vm` context) or with a custom prototype is refused the same way.
- `approveDevice` reads the decision's details back like the request's: a store whose `decideDeviceAuthorization` drops them is a `TypeError` naming the store's class.
