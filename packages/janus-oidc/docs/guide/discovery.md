# Discovery

`openid.discovery` answers `GET /.well-known/openid-configuration` (for an
issuer with a path, `/.well-known/openid-configuration/<path>`, Discovery §4.1;
anything else is a 404, a method other than GET a 405). It is public, cacheable
for five minutes and readable from any origin.

## What is in it

`janus-oauth`'s RFC 8414 metadata for the same issuer (its endpoints,
`code_challenge_methods_supported`, `token_endpoint_auth_methods_supported`,
`authorization_response_iss_parameter_supported`, `device_authorization_endpoint` when the server has the device grant on, and `pushed_authorization_request_endpoint` (with `require_pushed_authorization_requests` when required) when it has pushed authorization requests on, and `dpop_signing_alg_values_supported` when it has `dpop` on, …) with these members added
or stated:

| Member | Value |
| --- | --- |
| `issuer` | The server's issuer, the one every `iss` carries |
| `userinfo_endpoint` | `<issuer>/userinfo`, or `paths.userinfo` |
| `backchannel_logout_supported` | `true`; present only with the `backchannelLogout` option ([Back-channel logout](back-channel-logout.md)) |
| `backchannel_logout_session_supported` | `true`; present only with the `backchannelLogout` option, since the ID Tokens carry a `sid` ([Back-channel logout](back-channel-logout.md)) |
| `end_session_endpoint` | `<issuer>/end-session`, or `paths.endSession`; present only with the `endSession` option ([Logout](end-session.md)) |
| `jwks_uri` | From `janus-oauth` |
| `id_token_signing_alg_values_supported` | The algorithms of the published keys (`['ES256']`, `['EdDSA']`, or both during a switch) |
| `subject_types_supported` | `['public']` |
| `response_types_supported` | `['code']` |
| `scopes_supported` | The scopes of the server's resources |
| `claims_supported` | The ID Token claims (`sid` included), plus every claim a scope can release (your `scopeClaims` included; with a `scopeClaims` function, the table of the issuer the request went through) |
| `acr_values_supported` | Your `acrValuesSupported` option; the member is absent when it is unset |
| `claim_types_supported` | `['normal']` |
| `claims_parameter_supported`, `request_parameter_supported`, `request_uri_parameter_supported` | `false` |

## Urls

`openid.urls.discovery` and `openid.urls.userinfo` are the absolute URLs, and `openid.urls.endSession` too when the `endSession` option is set. The
document is built on each request from the server's metadata, so it follows a
key rotation (the algorithms) without a restart.

## It needs a JWKS and the `openid` scope

A server with opaque access tokens has no JWKS, and a server none of whose
resources offers `openid` cannot issue an ID Token. `endpoints()` refuses the
first at wiring time (`TypeError`); both are an `Error` at request time for
`issuers()`, whose servers are built on demand.
See [troubleshooting](../troubleshooting.md).

## Reading it with oauth4webapi

```ts
const response = await fetch(`${issuer}/.well-known/openid-configuration`);
const as = await oauth.processDiscoveryResponse(new URL(issuer), response);
```

`processDiscoveryResponse` checks that the document's `issuer` is the one you
asked for: the same rule `iss` follows.
