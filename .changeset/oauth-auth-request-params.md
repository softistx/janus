---
'@softistx/janus-oauth': minor
'@softistx/janus-oauth-mongo': minor
'@softistx/janus-oidc': minor
---

The pending authorization request keeps `acr_values`, `max_age`, `prompt` and `login_hint`, from `/authorize` and from `/par` (kept through the redemption), validated: `max_age` is a non-negative integer, `prompt` a list of `none`, `login`, `consent`, `select_account` (`none` alone), and a bad value is `invalid_request`. `AuthorizationView` gains `acrValues` (`[]`), `maxAge` (`null`), `prompt` (`[]`) and `loginHint` (`null`), and the GraphQL `OAuthRequest` the matching fields. The package keeps and exposes them and enforces none: the application decides what proof to demand. The request record gains four optional members (a third-party store passes the new conformance case `requests.authenticationHintsRoundTrip`), and the Mongo `oauthRequests` collections persist them (run `syncMongoOAuth`). `createOidcProvider({ acrValuesSupported })` publishes `acr_values_supported` in discovery.
