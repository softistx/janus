# Troubleshooting `@softistx/janus-oauth`

Installing `@softistx/janus*` fails with a 401 or 404? See
[the install entry](https://github.com/softistx/janus/blob/develop/packages/janus/docs/troubleshooting.md#installing-softistx-packages).

Each entry is headed by the text you see. Protocol refusals are an
`OAuthError` (a server fault such as a missing signing key is one too, with status 503) with an RFC `code` (`error`) and a `description`
(`error_description`); a refused client metadata document is a
`ClientMetadataError` whose `reason` is for your logs. Wiring mistakes are
`TypeError`s thrown when you call `createOAuthServer()` or
`createOAuthEndpoints()`, before any request.

## Index

**Install**
- [Optional peers are installed as required](#optional-peers-are-installed-as-required)

- Protocol: [`the session was ended`](#the-session-was-ended), [`the refresh token was already used`](#invalid_grant-the-refresh-token-was-already-used-the-grant-is-revoked), [no `refresh_token` in the token response](#no-refresh_token-in-the-token-response), [`unauthorized_client` on the code grant](#unauthorized_client-this-client-is-not-registered-for-the-authorization-code-grant), [`unauthorized_client` on the refresh grant](#unauthorized_client-this-client-is-not-registered-for-the-refresh-token-grant), [`resource is required (RFC 8707)`](#invalid_target-resource-is-required-rfc-8707), [`resource is not one this server issues tokens for`](#invalid_target-resource-is-not-one-this-server-issues-tokens-for), [`resource differs from the one the token was issued for`](#invalid_target-resource-differs-from-the-one-the-token-was-issued-for), [`redirect_uri is not one the client registered`](#redirect_uri-is-not-one-the-client-registered), [`scope is required`](#invalid_scope-scope-is-required-ask-for-at-least-one-scope-this-resource-offers), [`scope is longer than 1024 characters`](#scope-is-longer-than-1024-characters--state-is-longer-than-1024-characters), [issuer mismatch](#the-iss-or-the-metadata-issuer-is-not-the-public-origin), [`unmet_authentication_requirements` on `approve`](#unmet_authentication_requirements-the-request-asked-for-max_age-so-it-cannot-be-approved-with-an-unknown-authentication-time-authtime-null)
- Client metadata documents: [`the client metadata document could not be fetched or is not valid`](#invalid_client-the-client-metadata-document-could-not-be-fetched-or-is-not-valid), [address refusals](#clientmetadataerror-hostname-is-not-a-public-address--is-a-local-name--does-not-resolve), [response refusals](#clientmetadataerror-a-redirect-is-not-followed--answered-status--the-content-type-is-not-applicationjson), [document refusals](#clientmetadataerror-client_id-in-the-document-is-not-the-url-it-was-fetched-from--redirect_uris-), [a changed document is not seen](#a-changed-metadata-document-is-not-picked-up)
- Client authentication: [`client authentication failed` / `is required`](#invalid_client-client-authentication-failed--is-required), [a public client sent a secret](#invalid_client-this-client-is-public-token_endpoint_auth_method-none), [`client_secret in the body`](#invalid_client-client_secret-in-the-body-is-not-supported), [an unreadable Authorization header](#invalid_client-the-authorization-header-must-be-http-basic), [`client_id differs`](#invalid_request-client_id-differs-from-the-one-in-the-authorization-header), [`createClient: …`](#typeerror-createclient-), [`the caller is not allowed to introspect tokens`](#invalid_client-the-caller-is-not-allowed-to-introspect-tokens)
- Hooks: [`accessTokens.claims …`](#typeerror-createoauthserver-accesstokensclaims-), [`accessTokens.scopes …`](#typeerror-createoauthserver-accesstokensscopes-), [`no scope is allowed for this token`](#invalid_scope-no-scope-is-allowed-for-this-token), [`the tokenResponse hook …`](#typeerror-the-tokenresponse-hook-returned--a-standard-token-field-it-may-not-set)
- Dynamic registration: [`invalid_redirect_uri`](#invalid_redirect_uri), [`invalid_client_metadata`](#invalid_client_metadata), [`post_logout_redirect_uris: …`](#post_logout_redirect_uris-problem)
- Operation: [`temporarily_unavailable: no current signing key`](#temporarily_unavailable-createoauthserver-no-current-signing-key-run-rotatesigningkeys-before-issuing-jwt-access-tokens)
- Wiring: [`the store has no revokeSession() method`](#typeerror-the-store-has-no-revokesession-method), [`revokeSession: sid must be a non-empty string`](#typeerror-revokesession-sid-must-be-a-non-empty-string), [`undoApproval: the receipt is malformed`](#typeerror-undoapproval-the-receipt-is-malformed-), [`the store has no withdrawApproval() method`](#typeerror-the-store-has-no-withdrawapproval-method), [`createOAuthServer: …`](#typeerror-createoauthserver-), [`createOAuthEndpoints: …`](#typeerror-createoauthendpoints-), [`oauth store: …`](#typeerror-oauth-store-pass-an-oauthstore--the-store-has-no-method-method), [`is not a sha256 hex hash`](#typeerror--is-not-a-sha256-hex-hash--a-store-holds-hashes-never-a-code-or-a-token-hashoauthsecret), [`rotateSigningKeys: every must be longer than lead`](#typeerror-rotatesigningkeys-every-must-be-longer-than-lead), [`signing key store: …`](#typeerror-signing-key-store-pass-a-signingkeystore--the-store-has-no-method-method), [`authenticate: …`](#typeerror-authenticate--is-not-one-of-the-resources-given-to-createoauthserver), [`createOAuthIssuers: …`](#typeerror-createoauthissuers-)
- Bound grants: [`approve: bound must be …`](#typeerror-approve-bound-must-be--type-id--a-type-of-1-to-64-characters-and-an-id-of-1-to-200), [`the store does not implement listBoundGrants`](#typeerror-approve-the-store-does-not-implement-listboundgrants-so-it-cannot-keep-a-grants-bound-object), [GraphQL `bound` errors](#bad_user_input-and-forbidden-from-approveoauthrequest-with-bound)
- `bearerCaller`: [`Sessions are not accepted here`](#send-an-api-key-or-an-oauth-access-token-as-authorization-bearer-token-sessions-are-not-accepted-here), [`The token is unknown, expired, revoked or for another resource.`](#the-token-is-unknown-expired-revoked-or-for-another-resource), [`The sign-in store cannot answer.`](#the-sign-in-store-cannot-answer-retry-shortly)
- Authorization details: [limits](#invalid_authorization_details-authorization_details-is-longer-than-4096-bytes--8192-bytes--is-nested-deeper-than-8-levels--holds-more-than-16-details--writes-a-key-twice-in-one-object--holds-a-number-outside-the-safe-range), [not an array of objects](#invalid_authorization_details-authorization_details-is-not-valid-json--must-be-a-non-empty-json-array--authorization_details0-must-be-a-json-object), [`type` is not one this client may use](#invalid_authorization_details-authorization_details0type-is-not-one-this-client-may-use), [the other refusals and wiring `TypeError`s](#authorization-details-rfc-9396)
- Device authorization: [`unauthorized_client`](#unauthorized_client-this-client-is-not-registered-for-the-device-authorization-grant), [`unsupported_grant_type`](#unsupported_grant_type-the-device-authorization-grant-is-not-enabled-on-this-server), [the store capability `TypeError`](#typeerror-createoauthserver-deviceauthorization-needs-a-store-with-the-oauthdeviceauthorizations-capability-insertdeviceauthorization-finddeviceauthorization-decidedeviceauthorization-polldeviceauthorization), [`expired_token` and `invalid_grant`](#expired_token-and-invalid_grant-on-a-device-poll), [`slow_down`](#slow_down-polled-too-fast-wait-n-seconds-between-polls), [`authorization_pending`](#authorization_pending-the-user-has-not-decided-yet), [`the user code is unknown`](#invalid_request-the-user-code-is-unknown-already-decided-or-lapsed), [the device endpoint's `authorization_details` refusals](#invalid_authorization_details-at-the-device-endpoint-authorization_details-is-longer-than-8192-bytes--authorization_details0type-is-not-offered-for-this-resource--is-not-one-this-client-may-use), [`a detail was not asked for` on `approveDevice`](#invalid_authorization_details-a-detail-was-not-asked-for-a-user-may-allow-fewer-details-never-more-or-other-ones-approvedevice), [`allow at least one scope or authorization detail` on `approveDevice`](#invalid_scope-allow-at-least-one-scope-or-authorization-detail-or-deny-the-request-approvedevice), the GraphQL `authorizationDetails` selection: [`… is longer than 8192 bytes`](#bad_user_input-authorizationdetails-is-longer-than-8192-bytes-approveoauthdevicerequest), [`… is nested deeper than 8 levels`](#bad_user_input-authorizationdetails-is-nested-deeper-than-8-levels-approveoauthdevicerequest), [`… writes a key twice in one object`](#bad_user_input-authorizationdetails-writes-a-key-twice-in-one-object-approveoauthdevicerequest), [`… holds a number outside the safe range`](#bad_user_input-authorizationdetails-holds-a-number-outside-the-safe-range-approveoauthdevicerequest), [`… is not valid JSON`](#bad_user_input-authorizationdetails-is-not-valid-json-approveoauthdevicerequest), [`… must be a non-empty JSON array`](#bad_user_input-authorizationdetails-must-be-a-non-empty-json-array-approveoauthdevicerequest), [`… holds more than 16 details`](#bad_user_input-authorizationdetails-holds-more-than-16-details-approveoauthdevicerequest), [`…[0] must be a JSON object`](#bad_user_input-authorizationdetails0-must-be-a-json-object-approveoauthdevicerequest), [`…[0].type must be a string of 1 to 64 characters`](#bad_user_input-authorizationdetails0type-must-be-a-string-of-1-to-64-characters-approveoauthdevicerequest), [the `authorizeDevice` store `TypeError`](#typeerror-authorizedevice-the-store-class-did-not-keep-the-authorizationdetails-of-a-device-authorization-), [`approveDevice: freshWithin is set …`](#typeerror-approvedevice-freshwithin-is-set-so-pass-the-authenticated-that-consent-or-authauthenticate-answered-not-a-bare-user)
- Token exchange: [`unsupported_grant_type`](#unsupported_grant_type-the-token-exchange-grant-is-not-enabled-on-this-server), [`unauthorized_client`](#unauthorized_client-this-client-is-not-registered-for-the-token-exchange-grant), [a public client](#invalid_client-client-authentication-is-required-only-a-confidential-client-client_secret_basic-may-do-this), [`access_denied`](#access_denied-the-token-exchange-policy-refused-this-exchange), [the policy's answer](#typeerror-tokenexchangepolicy-must-answer--mode-delegation--impersonation-scopes--or-null), [`tokenExchange.policy must be a function`](#typeerror-createoauthserver-tokenexchangepolicy-must-be-a-function), [`createClient: …`](#typeerror-createclient-the-token-exchange-grant-needs-a-confidential-client-tokenendpointauthmethod-client_secret_basic--createclient-granttypes-lists-the-token-exchange-grant-which-needs-the-server-to-offer-it-the-tokenexchange-option-of-createoauthserver), [registration refuses the URN](#invalid_client_metadata-grant_types-the-token-exchange-grant-is-not-offered-to-dynamically-registered-clients), [the token pair](#invalid_request-subject_token-is-required--subject_token_type-is-given-without-subject_token--subject_token-is-given-without-subject_token_type--subject_token_type-must-be-urnietfparamsoauthtoken-typeaccess_token), [`requested_token_type`](#invalid_request-requested_token_type-must-be-urnietfparamsoauthtoken-typeaccess_token), [an unknown subject or actor token](#invalid_grant-the-subject-token-is-unknown-expired-or-revoked--the-actor-token-is-unknown-expired-or-revoked), [already delegated](#invalid_grant-the-subject-token-is-already-delegated-it-cannot-be-exchanged-again--the-actor-token-is-already-delegated-it-cannot-act-again), [an exchanged token as subject or actor](#invalid_grant-the-subject-token-was-itself-exchanged-it-cannot-be-exchanged-again--the-actor-token-was-itself-exchanged-it-cannot-act), [the client revoked mid-exchange](#invalid_grant-the-exchanging-client-was-deleted-or-lost-the-token-exchange-grant), [another client's actor token](#invalid_grant-the-actor-token-was-not-issued-to-the-exchanging-client), [a bound token with no proof](#invalid_grant-the-subject-token-is-bound-to-a-dpop-key-send-a-proof-of-that-key-and-the-actor-token-), [the proof's key](#invalid_dpop_proof-the-proof-is-not-from-the-key-the-subject-token-is-bound-to-and-the-actor-token-), [`the subject token has lapsed`](#invalid_grant-the-subject-token-has-lapsed), [`scope asks for more`](#invalid_scope-scope-asks-for-more-than-the-subject-token-holds), [no scope left](#invalid_scope-no-scope-is-left-the-target-resource-offers-none-of-what-the-subject-token-holds-and-the-request-asks-for--the-policy-allows-none-of-the-requested-scopes), [`invalid_target`](#invalid_target-resource-is-not-one-this-server-issues-tokens-for--resource-and-audience-name-different-targets), [`authorization_details` sent](#invalid_request-authorization_details-is-not-accepted-at-token-exchange-the-new-token-inherits-the-subject-tokens-narrowed-by-the-policy), [a detail the policy widens](#typeerror-tokenexchangepolicy-answered-an-authorization-detail-the-exchange-does-not-hold-it-can-only-narrow), [a policy's non-list details](#typeerror-tokenexchangepolicy-answered-authorizationdetails-that-is-not-a-list-of-objects)
- Pushed authorization requests: [`invalid_request_uri`](#invalid_request_uri-request_uri-is-unknown-already-used-or-lapsed), [`pushed authorization request required`](#invalid_request-pushed-authorization-request-required), [`this server does not offer`](#invalid_request-this-client-requires-pushed-authorization-requests-which-this-server-does-not-offer), [`lifetimes.pushedRequest`](#typeerror-createoauthserver-lifetimespushedrequest-must-not-be-longer-than-lifetimesrequest), [`createClient: requirePushedAuthorizationRequests`](#typeerror-createclient-requirepushedauthorizationrequests-must-be-a-boolean), [`required` not a flag or function](#typeerror-createoauthserver-pushedauthorizationrequestsrequired-must-be-a-boolean-or-a-function-of-the-client), [a `required` function that does not answer a boolean](#typeerror-createoauthserver-a-required-function-must-answer-a-boolean-synchronously)
- Client credentials: [`unsupported_grant_type`](#unsupported_grant_type-the-client_credentials-grant-is-not-enabled-on-this-server), [`invalid_client`](#invalid_client-client-authentication-failed-on-the-client-credentials-grant), [`unauthorized_client`](#unauthorized_client-this-client-is-not-registered-for-the-client-credentials-grant), [`invalid_scope`](#invalid_scope-on-the-client-credentials-grant), [`invalid_target`](#invalid_target-on-the-client-credentials-grant), [`authorization_details`](#invalid_request-authorization_details-is-not-accepted-by-the-client_credentials-grant), [`invalid_dpop_proof`](#invalid_dpop_proof-on-the-client-credentials-grant), [a client-only subject token](#invalid_grant-the-subject-token-belongs-to-a-client-not-a-user-it-cannot-be-exchanged), [the wiring `TypeError`s](#typeerror-client-credentials-wiring), [registration refuses the grant](#invalid_client_metadata-grant_types-the-client_credentials-grant-is-not-offered-to-dynamically-registered-clients), [upgrading](#upgrading-to-the-client_credentials-grant)
- DPoP: [`this server / client requires DPoP-bound access tokens`](#invalid_dpop_proof-this-server-requires-dpop-bound-access-tokens-send-a-dpop-proof--this-client-requires-dpop-bound-access-tokens-send-a-dpop-proof), [the proof's shape and limits](#dpop), [`the proof is too old`](#invalid_dpop_proof-the-proof-is-too-old--the-proof-is-from-the-future), [`htm` / `htu`](#invalid_dpop_proof-htm-does-not-match--htu-does-not-match), [`the proof was already used`](#invalid_dpop_proof-the-proof-was-already-used), [the key a code or refresh token is bound to](#invalid_dpop_proof-the-proof-is-not-from-the-key-the-authorization-request-announced), [`use_dpop_nonce`](#use_dpop_nonce-the-proof-needs-the-current-nonce), [a 401 `DPoP` challenge at a resource](#401-dpop-errorinvalid_token-at-a-resource), [the wiring `TypeError`s](#typeerror-createoauthserver-dpop-needs-dpopreplay-creatememorydpopreplaycache-for-a-single-instance-or-the-mongo-cache-of-janus-oauth-mongo-unless-dpopnonce-is-set), [`required` not a flag or function](#typeerror-createoauthserver-dpoprequired-must-be-a-boolean-or-a-function-of-the-client), [a `required` function that does not answer a boolean](#typeerror-createoauthserver-a-required-function-must-answer-a-boolean-synchronously-1)
- Events: [`events must be a function`](#typeerror-createoauthserver-events-must-be-a-function-that-takes-an-oauth-event-or-an-array-of-them), [`OAUTH_EVENT_FAILED`](#process-warning-oauth_event_failed-the-events-listener-failed-on-type-id)
- Consent: [`deny: … is not an authorization error`](#typeerror-deny-error-is-not-an-authorization-error), [`allow at least one scope`](#invalid_scope-allow-at-least-one-scope-or-deny-the-request), [`approve: amr must be an array of strings`](#typeerror-approve-amr-must-be-an-array-of-strings), [`approve: sid must be a non-empty string`](#typeerror-approve-sid-must-be-a-non-empty-string), [`approve: freshWithin is set …`](#typeerror-approve-freshwithin-is-set-so-pass-the-authenticated), [`STEP_UP_REQUIRED`](#step_up_required-on-approve) (also on the admin revoke), [`Unexpected error.`](#unexpected-error-on-approveoauthrequest-with-a-scope-that-was-not-asked-for)

---

## Protocol

### `invalid_target`: `resource is required (RFC 8707)`

**When:** `/authorize` or the `authorization_code` grant arrives without a `resource` parameter, and the server has no `defaultResource`.

**Why:** the server issues a token for one named resource and does not guess one. The token request must repeat the `resource` of the authorization request.

**Or:** set `defaultResource` to the resource such clients mean ([guide](guide/openid-hooks.md#defaultresource)); a `resource` the client does send is never replaced.

**Fix:**

```ts
const url = new URL('https://id.example.com/authorize');
url.searchParams.set('resource', 'https://api.example.com/mcp'); // the resource, as you registered it
// ...and send the same resource in the POST /token body
```

An MCP client takes the value from the protected resource metadata (`resource`), which `protectedResource()` serves.

### `invalid_target`: `resource is not one this server issues tokens for`

**When:** `/authorize` with a `resource` that is not a key of `resources`.

**Why:** the comparison is on the exact string. `https://api.example.com/mcp` and `https://api.example.com/mcp/` are different resources, as are `http:` and `https:` or a different case in the path.

**Fix:** give the client the same string you wrote as the key.

```ts
const oauth = createOAuthServer({
	// ...
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } }, // no trailing slash here ...
});
// ... so the client must send resource=https://api.example.com/mcp, no trailing slash
```

### `invalid_target`: `resource differs from the one the token was issued for`

**When:** the `refresh_token` grant carries a `resource` other than the one the refresh token was issued for.

**Why:** a refresh token stays bound to its resource; rotation never moves it to another. The one tolerated difference is a [query added to the resource](guide/refresh-and-grants.md#resource-on-refresh): another scheme, host, port or path, a trailing slash, a `#`, or a different query on a resource that has one, are refused. So are a value your `resources` lists on its own, and a query with a space, a non-ASCII character, `"`, `<`, `>` or a broken `%` escape.

**Fix:** omit `resource` on refresh, or send the one of the first token request. Another resource needs a new authorization.

### `redirect_uri is not one the client registered`

**When:** `/authorize` (shown to the user, never redirected) and, as `invalid_grant`, `redirect_uri differs from the authorization request` on `/token`.

**Why:** the match is exact, query included. Only a loopback IP literal may change its port (`http://127.0.0.1/callback`).

**Fix:** register the URI the client sends, and send the same one on `/authorize` and `/token`. For a native client, register `http://127.0.0.1/callback` (see [Loopback redirect URIs](guide/authorization.md#loopback-redirect-uris)).

### `invalid_scope`: `scope is required: ask for at least one scope this resource offers`

**When:** `/authorize` or `/device_authorization` with no `scope`, an empty one or only spaces. On `/authorize` it is redirected with `state` and `iss`; on the device endpoint it is a 400.

**Why:** a request for nothing can never yield a token, and approving it would have revoked the user's standing grant.

**Fix:** send `scope` (a space-separated list the resource offers); publish them as `scopes_supported` in your metadata. A resource declared with `scopes: []` is a wiring `TypeError` at `createOAuthServer`.

### `scope is longer than 1024 characters` / `state is longer than 1024 characters`

**When:** `/authorize`. A `nonce` longer than 1024 characters is `invalid_request` (`nonce is longer than 1024 characters`), redirected, and a repeated `nonce` is `invalid_request` too.

**Also:** a long `scope` is answered `invalid_scope` (`scope is longer than 1024 characters`) on the redirect; a long `state` is `invalid_request` (`state is longer than 1024 characters`), shown to the user and never redirected.

**Why:** both are echoed back and kept with the pending request, so the server caps each at 1024 characters.

**Fix:** send the scopes the resource offers (a space-separated list, each once) and a short opaque `state`, such as a random id kept in the client's session rather than the state itself.

### `invalid_request`: `max_age must be …` / `prompt must be …` / `acr_values is longer than 1024 characters`

**When:** `/authorize` or `/par`. `max_age` is not a non-negative integer of seconds (at most 2147483647), `prompt` has a value other than `none`, `login`, `consent` or `select_account`, `prompt=none` is combined with another value, or `acr_values` or `login_hint` is over 1024 characters. A repeated parameter is refused too.

**Why:** the four are kept on the pending request and shown on `AuthorizationView`, so each is checked first. The package does not enforce them: acting on them is your application's job ([authentication hints](guide/authorization.md#authentication-hints)).

**Fix:** send `max_age=300`, `prompt=login consent`, `acr_values=urn:example:mfa`.

### `unmet_authentication_requirements`: `the request asked for max_age, so it cannot be approved with an unknown authentication time (authTime: null)`

**When:** `approve`, on a request that sent `max_age`, with `authTime: null` (from your code or from `approveOptions`; through GraphQL the answer is `BAD_USER_INPUT`, 400). Nothing is consumed and the request stays pending.

**Why:** the client asked for a bound on how old the authentication may be, so the ID Token must say when it happened ([unknown authentication time](guide/openid-hooks.md#an-unknown-authentication-time)).

**Fix:** re-authenticate the user and approve with that time, or answer the client:

```ts
await oauth.deny(requestId, { error: 'unmet_authentication_requirements' });
```

### The `iss` or the metadata `issuer` is not the public origin

**When:** a client library refuses the authorization response or the metadata (RFC 9207 `iss` differs from the metadata `issuer`, or the metadata `issuer` differs from the URL the document was fetched from). Typical behind a reverse proxy.

**Why:** `issuer` is returned verbatim as `iss` on every redirect and as `issuer` in the metadata. If you wrote the internal address (`http://localhost:3000`), clients see that. The metadata is also served only at the well-known path the issuer implies, so a proxy that strips the path prefix gives a 404.

**Fix:**

```ts
const oauth = createOAuthServer({
	issuer: process.env.PUBLIC_ORIGIN as string, // e.g. https://id.example.com, never the internal address
	// ...
});
```

Keep the path prefix intact when proxying, and give every client the same issuer string.

### `unauthorized_client`: `this client is not registered for the authorization code grant`

**When:** `/authorize` (a redirect to the client's redirect URI carrying `error=unauthorized_client`), or `/token` with `grant_type=authorization_code` (400). Nothing is spent: the code is not consumed. The refresh grant has [its own entry](#unauthorized_client-this-client-is-not-registered-for-the-refresh-token-grant).
**Why:** the client's `grantTypes` is enforced and an explicit list is taken as written, so `['authorization_code']` or a device client's `[DEVICE_GRANT]` cannot refresh, and `[DEVICE_GRANT]` alone cannot start the code flow. A client with no list takes `authorization_code` and `refresh_token`. Such a client gets no refresh token at all ([see below](#no-refresh_token-in-the-token-response)). This surfaced after upgrading from a version that ignored the list for these grants.
**Fix:** list the grant on the client, once per stored client:

```ts
const client = await store.findClient(id);
if (client?.grantTypes !== undefined && !client.grantTypes.includes('refresh_token'))
	await store.upsertClient({ ...client, grantTypes: [...client.grantTypes, 'refresh_token'] });
```

This only touches clients with an explicit list. A stored `[]` or `['refresh_token']` has no usable grant: set `['authorization_code', 'refresh_token']` on it instead, or clear `grantTypes`.

The Mongo `updateMany` steps for every stored client are in the [refresh guide](guide/refresh-and-grants.md#a-clients-granttypes).

### No `refresh_token` in the token response

**When:** after the code or device grant, the answer holds `access_token` but no `refresh_token`.
**Why:** the client's `grantTypes` is an explicit list without `refresh_token` (`['authorization_code']`, `[DEVICE_GRANT]`). Such a client cannot refresh, so the server issues it none (the key is absent, never `null`). A client with no list, or a request with no known client, gets one.
**Fix:** list the grant:

```ts
await store.upsertClient({ ...client, grantTypes: [...(client.grantTypes ?? []), 'refresh_token'] });
```

For stored clients in MongoDB: `db.oauthClients.updateMany({ grantTypes: { $exists: true, $nin: ['refresh_token'] } }, { $addToSet: { grantTypes: 'refresh_token' } })` (and `oauthPartitionedClients`). See [refresh and grants](guide/refresh-and-grants.md#a-clients-granttypes).

### `unauthorized_client`: `this client is not registered for the refresh token grant`

**When:** `/token` with `grant_type=refresh_token` (400), for any refresh token, a valid, unknown or garbage one alike. Nothing is rotated or spent, and the answer does not reveal whether the token exists.
**Why:** the client's `grantTypes` is explicit and leaves out `refresh_token` (`['authorization_code']`, a device client's `[DEVICE_GRANT]`). Such a client gets no refresh token at sign-in; a token it still holds from before 0.16.0, or any other, is refused here ([no `refresh_token` in the token response](#no-refresh_token-in-the-token-response)).
**Fix:** add `refresh_token` to the client's list, as in the [entry above](#unauthorized_client-this-client-is-not-registered-for-the-authorization-code-grant).

---

### Revoking a refresh token leaves other tokens of the user working

**When:** `/revoke` answered 200 for a refresh token, and another access or
refresh token of the same user, client and resource is still accepted.

**Why:** revocation ends one [chain](guide/refresh-and-grants.md#what-a-chain-is):
the tokens of one sign-in. Another sign-in under the same grant keeps its own.

**Fix:** to end everything the user allowed the client, revoke the grant:

```ts
await oauth.grants.revoke(user, grantId);
```

### Revoking a refresh token still ends every sign-in

**When:** signing out on one device signs the user out on the others too.

**Why:** the store does not implement
[`revokeTokenChain`](guide/store.md#revoking-one-chain-optional-capability), so
the server revokes the whole grant. Or the revoked refresh token carries no
chain: it was issued before chains were recorded, or the store does not answer
its `chainId` back.

**Fix:** implement the capability in your store, or take an adapter that has it.

## Client metadata documents

A `client_id` that is an `https:` URL is fetched when `registration.metadataDocuments` is on. Callers of the protocol only see a generic refusal; the cause is in the `ClientMetadataError`.

### `invalid_client`: `the client metadata document could not be fetched or is not valid`

**When:** `/authorize` or `/token` with a URL `client_id` whose document was refused.

**Why:** any `ClientMetadataError` becomes this one `invalid_client`, on purpose, so the server is no oracle for probing your network. The reason is on `error.cause`.

**Fix:** log it.

```ts
import { ClientMetadataError } from '@softistx/janus-oauth';

createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	onError(error) {
		if (error.cause instanceof ClientMetadataError) {
			console.warn(error.cause.reason, error.cause.message);
		}
	},
});
```

Then see the three entries below by `reason`.

### `ClientMetadataError`: `the host is a non-public address` / `is a local name` / `does not resolve` / `the host is not an allowed host` / `the port is not an allowed port`

**When:** `reason` is `blocked_address`, `unresolvable`, `host_not_allowed` (`the host is not an allowed host`), `port_not_allowed` (`the port is not an allowed port`) or `invalid_client_id` (`not a canonical https: URL with a path`).

**Why:** the fetch refuses loopback, private and link-local addresses, local names, and a name that resolves to one of them (SSRF guard). A `client_id` must be an `https:` URL with a path and no fragment or dot segments.

**Fix:** use a public host and a path (`https://client.example.com/oauth/client.json`). To limit who may be fetched, set `allowHosts`. A `port_not_allowed` means the URL names a port outside your `allowPorts`: serve the document on a listed port (443 when the URL has none), or add the port. Never turn the guard off for a development address; run the client on a public host or register it by hand.

### `<label>: allowHosts holds …, not a host name`

**When:** `createClientMetadataFetcher` or `createGuardedFetch` is built (`metadata documents` or `guarded fetch` is the label), with an `allowHosts` entry that is empty, has a scheme, a path, a port, a bare `*.` or surrounding spaces. Its sibling `allowPorts holds …, not a port (1 to 65535)` is the same for a port.

**Why:** an entry is a host name, not a URL: it would never match, and every host would then be refused.

**Fix:** write an exact name (`client.example.com`), `*.example.com` for subdomains, or a bracketed IPv6 literal in its canonical form (`[2606:4700::1]`; the error names the canonical form of `[::ffff:1.2.3.4]`, which is `[::ffff:102:304]`).

### `ClientMetadataError`: `a redirect is not followed` / `answered <status>` / `the content type is not application/json`

**When:** `reason` is `redirect`, `status`, `content_type`, `too_large` (`the document is longer than <n> bytes`), `invalid_json` (`the document is not JSON`), `timeout` (`no complete answer within <n> ms`) or `network` (`the request failed`).

**Why:** the fetch does not follow redirects, wants a `200` with `application/json`, reads a capped body and has a timeout. `network` also covers a connection that none of the checked addresses accepted and a certificate that is not the host's: the default transport connects to the address that passed the check, never to a second resolution of the name.

**Fix:** serve the document itself, not a redirect (a CDN or `www` redirect counts), with `content-type: application/json`, and keep it small.

### `ClientMetadataError`: `client_id in the document is not the URL it was fetched from` / `redirect_uris …`

**When:** `reason` is `client_id_mismatch` or `invalid_document` (`the document is not a JSON object`, `redirect_uris must be a list of 1 to 20 URIs`, `token_endpoint_auth_method must be none: a public client`, or a redirect URI problem).

**Why:** the document must name the URL it is served at, exactly, and describe a public client with 1 to 20 valid redirect URIs.

**Fix:**

```json
{
	"client_id": "https://client.example.com/oauth/client.json",
	"client_name": "Example client",
	"redirect_uris": ["https://client.example.com/callback"],
	"token_endpoint_auth_method": "none"
}
```

### A changed metadata document is not picked up

**When:** you edited the document (a new redirect URI) and the server still refuses the new one.

**Why:** the fetched document is cached for the freshness the response states (`max-age`, `Expires`), within the configured bounds; `no-store`, `no-cache` and `max-age=0` mean it is fetched again.

**Fix:** serve `Cache-Control: max-age=<short>` or `no-cache` on the document while you change it, or wait for the stored copy to lapse.

---

## Client authentication

Every entry here is an `OAuthError` `invalid_client` (401 with `WWW-Authenticate:
Basic realm="oauth"` at the token, revocation and introspection endpoints)
unless it says otherwise. See [Client authentication](guide/client-authentication.md).

### `invalid_client`: `client authentication failed` / `… is required`

**When:** a confidential (`client_secret_basic`) client sends a wrong secret or an
unknown `client_id` in the Basic header (`client authentication failed`), or sends
no Basic header (`client authentication is required: this client uses
client_secret_basic`). On `/introspect`: `client authentication is required: send
the client_id and client_secret of a confidential client…` without a header, and
`…only a confidential client (client_secret_basic) may do this` for a public one.

**Also:** an introspection hook that read `Authorization` as a bearer token now fails before it runs: `/introspect` requires a confidential client's Basic credentials first.

**Why:** the description is the same for a wrong secret and an unknown client, so
the answer does not say which client ids exist. A code is not spent by a failed
authentication.

**Fix:** send `Authorization: Basic base64(urlencode(client_id) + ':' + urlencode(secret))`.
A secret with `:`, `+` or `%` must be form-urlencoded before the base64, or it is read wrongly.
Keep the secret from `createClient()` / registration: it is shown once.

### `invalid_client`: `this client is public (token_endpoint_auth_method "none")`

**When:** a client without a secret sends a Basic header at `/token` or `/revoke`.

**Why:** a public client proves itself with PKCE; a credential it holds nothing
for would be ignored, and ignoring it hides a client that thinks it is
confidential.

**Fix:** drop the header and send `client_id` in the body, or create the client as
`client_secret_basic`.

### `invalid_client`: `client_secret in the body is not supported`

**When:** the form body has a `client_secret` parameter.

**Why:** only `client_secret_basic` is offered; the metadata says so
(`token_endpoint_auth_methods_supported`).

**Fix:** move the secret to the Basic header.

### `invalid_client`: `the Authorization header must be HTTP Basic`

**When:** the header is another scheme (`Bearer`), is not valid base64, has no
`:` or an empty `client_id`.

**Why:** a credential that cannot be read is refused, never ignored: ignoring it
would treat the caller as a public client.

**Fix:** `Authorization: Basic <base64 of client_id:client_secret>`. Check that a
proxy does not rewrite or strip the header.

### `invalid_request`: `client_id differs from the one in the Authorization header`

**When:** the body's `client_id` is not the Basic header's.

**Fix:** send one, or the same in both.

### `TypeError: createClient: …`

**When:** `oauth.createClient()` with a name that is empty or has control or
bidirectional characters, no redirect URI (required only when `grantTypes` is unset or includes `authorization_code`: a device-only client may pass `redirectUris: []`), a redirect URI the rules refuse
(`http:` outside localhost, a fragment, …), or a `tokenEndpointAuthMethod` other
than `none` or `client_secret_basic`, or a `grantTypes` list with none of `authorization_code`, the device URN, the token-exchange URN and `client_credentials` (`[]`, `['refresh_token']`: such a client could use no grant). The messages: `createClient: name is
required`, `createClient: redirectUris needs at least one URI`,
`createClient: tokenEndpointAuthMethod must be none or client_secret_basic` and
`createClient: grantTypes must hold authorization_code or urn:ietf:params:oauth:grant-type:device_code or urn:ietf:params:oauth:grant-type:token-exchange or client_credentials, else the client can use no grant (refresh_token alone, or [], is inert)` and `createClient: requirePushedAuthorizationRequests must be a boolean` ([entry](#typeerror-createclient-requirepushedauthorizationrequests-must-be-a-boolean)).

**Why:** the input comes from your code, so it is a `TypeError`; the same
problems from a registration request are `invalid_client_metadata` /
`invalid_redirect_uri`.

**Fix:** pass a short plain-text `name`, `https:` (or loopback) `redirectUris` and, for `grantTypes`, `authorization_code`, the device URN, the token-exchange URN or `client_credentials` (with `refresh_token` beside it for a client that refreshes).

### `invalid_client`: `the caller is not allowed to introspect tokens`

**When:** `/introspect` with valid confidential-client credentials, but `introspection.authorize(request, client)` answered `false`.

**Why:** authenticating is not being admitted: `authorize` decides which confidential client may introspect, and which resources.

**Fix:** admit your gateway by id: `authorize: (_request, client) => client.id === gatewayClientId && { resources: [mcpUrl] }`.

### `TypeError: createOAuthServer: accessTokens.claims …`

**When:** the `accessTokens.claims` hook returns `iss`, `sub`, `aud`, `exp`,
`iat`, `nbf`, `jti`, `client_id`, `scope` or `cnf` (`cannot set the reserved claim
'sub'`), or something that is not an object (`must return an object or
nothing`); or `claims` is wired without `format: 'jwt'` or is not a function.

**Why:** those claims are the server's; a hook that could set them could forge
the user, the audience or the scope of a signed token. The request is rejected
before any token is stored (a refresh token is not rotated; a hook that throws
reaches you with its own error).

**Fix:** return only your own claims (`roles`, `tenant`, …) and wire `claims`
beside `format: 'jwt'` and `keys`.

### `TypeError: createOAuthServer: accessTokens.scopes …`

**When:** the `accessTokens.scopes` hook returns a scope the token was not
granted (`cannot widen the granted scopes: 'admin' was not granted`) or
something that is not an array of strings; or `scopes` is not a function. An
empty result answers `invalid_scope` instead.

**Why:** the hook only narrows, so a bug cannot give a token a scope the user
never consented to. The request is rejected before any token is stored. An
authorization code or a device approval is already spent, so the client has to
start the flow again; a refresh token is not rotated and still works once the
hook is fixed.

**Fix:** return a subset of the `scopes` the hook is given, for example
`scopes.filter((scope) => allowed.has(scope))`. To refuse the token, return `[]`.

### `invalid_scope`: `no scope is allowed for this token`

**When:** the `accessTokens.scopes` hook returned `[]` for a code, refresh,
device, token exchange or client credentials request.

**Why:** a token with no scope is useless, so the request is refused instead of
issuing it. Nothing is stored. A code or device approval is spent; a refresh
token stays valid and is not rotated.

**Fix:** this is the hook doing its job (the subject has lost every right).
Return at least one of the granted `scopes` when the subject still has a right,
or let the client answer the user with a sign-in that asks for fewer scopes.

### `TypeError: the tokenResponse hook returned "…", a standard token field it may not set`

**When:** the `tokenResponse` hook returns `access_token`, `token_type`,
`expires_in`, `refresh_token` or `scope`; or returns something that is not an
object (`the tokenResponse hook must return an object of extra fields, or
nothing`).

**Why:** those five fields are the server's; a hook that could replace them could
hand out a token that is not the one stored. The request is rejected before any
token is stored.

**Fix:** return only the extra fields (`id_token`, …). It reaches your framework
as a server error, like a store failure.

---

## Dynamic registration

### `invalid_redirect_uri`

**When:** `POST /register` (or `oauth.registerClient()`). Descriptions: `redirect_uris must be a list of 1 to 10 URIs`; `redirect_uris: a URI is not an absolute URL` / `must be an https: URL, or http: on localhost` / `must not carry a fragment` / `must not carry credentials` / `must not contain a wildcard`; `redirect_uris: a URI is not one this server accepts`. The message never repeats the URI: it is in the request you sent.

**Why:** a redirect URI must be absolute `https:` (or loopback `http:`), and, under a restricted policy, listed in the policy.

**Fix:**

```ts
registration: {
	dynamic: { redirectUris: ['https://app.example.com/callback', 'http://127.0.0.1/callback'] },
},
```

### `invalid_client_metadata`

**When:** `POST /register` with a body that is not `application/json` (`the body must be application/json`), is not valid JSON (`the body is not valid JSON`), is not an object (`the registration request must be a JSON object`), or asks for something this server does not offer (a `token_endpoint_auth_method` other than `none` or `client_secret_basic`, another grant type). More descriptions: `grant_types may only hold authorization_code and refresh_token`, `grant_types: the token exchange grant is not offered to dynamically registered clients` ([entry](#invalid_client_metadata-grant_types-the-token-exchange-grant-is-not-offered-to-dynamically-registered-clients)), `grant_types: the client_credentials grant is not offered to dynamically registered clients` ([entry](#invalid_client_metadata-grant_types-the-client_credentials-grant-is-not-offered-to-dynamically-registered-clients)), `response_types may only hold code`, and for `client_name`: `client_name must be a string`, `client_name must not contain control characters`, `client_name must not contain bidirectional controls` (U+202A to U+202E, U+2066 to U+2069), `client_name is longer than 100 characters`.

**Why:** only public (`none`) and `client_secret_basic` clients using `authorization_code` and `refresh_token` are registered.

**Fix:** send `content-type: application/json` and a body like this one.

```json
{ "redirect_uris": ["https://app.example.com/callback"], "token_endpoint_auth_method": "none", "client_name": "App" }
```

A server with dynamic registration `'off'` answers `invalid_request`: `dynamic client registration is not offered`.

### `backchannel_logout_uri …`

**When:** a client's Back-Channel Logout settings are refused: dynamic registration answers `invalid_client_metadata` with `backchannel_logout_uri <problem>`, `backchannel_logout_session_required must be a boolean`, or `backchannel_logout_uri: not on the origin of a URI this server accepts` (restricted mode); `createClient` throws `TypeError: createClient: backchannelLogoutUri <problem>` (or `backchannelLogoutSessionRequired must be a boolean` / `needs backchannelLogoutUri`).

**Why:** the URI must be an absolute `https:` URL, at most 2048 characters, with no fragment or credentials; the flag is a boolean and needs a URI; in `dynamic: { redirectUris: [...] }` mode the URI must share the origin of a listed redirect URI. A client metadata document's fields are ignored, not refused.

**Fix:** register an `https:` URI on the client's own origin. `backchannelUriProblem(uri)` returns the `<problem>` text ahead of time.

### `post_logout_redirect_uris: <problem>`

**When:** a client's post-logout URIs (RP-Initiated Logout) are refused, in three places: dynamic registration answers `invalid_client_metadata` with `post_logout_redirect_uris: <problem>` (or `post_logout_redirect_uris: a URI is not one this server accepts` in the restricted mode); `createClient` throws `TypeError: createClient: postLogoutRedirectUris: <problem>`; a client metadata document fails with a `ClientMetadataError` (`invalid_document`) whose message is `post_logout_redirect_uris: <problem>`.

**Why:** `<problem>` is `holds more than 10 URIs`, `a URI <redirect URI rule>` (`https:` or loopback `http:`, no fragment, the rules of `redirect_uris`), or `must be a list of strings`.

**Fix:** send a list of at most 10 absolute URIs that pass the redirect URI rules; in `dynamic: { redirectUris: [...] }` restricted mode they must also be on the allowed list.

---

## Wiring

### `TypeError: undoApproval: the receipt is malformed (…)`

**When:** `oauth.grants.undoApproval(user, receipt)`. The parentheses name the member (`receipt`, `by`, `left.updatedAt`, …) or `previous allows more than left`.

**Why:** the receipt is not what `approve` or `approveDevice` answered: cut down, edited, or its dates turned into `Date`s by the code that stored it. It is checked whole before any write, so nothing changed.

**Fix:** store the receipt as it is and pass it back unchanged:

```ts
await db.pending.insert({ id, receipt: JSON.stringify(receipt) });
await oauth.grants.undoApproval(user, JSON.parse(row.receipt));
```

### `TypeError: the store has no withdrawApproval() method`

**When:** `oauth.grants.undoApproval` over a store without the optional `undo` capability (`restoreGrant()` likewise). `assertOAuthStore` refuses a store with one method and not the other.

**Why:** the undo needs two writes the required port does not have. `approve` and `approveDevice` work over such a store, and nothing changed.

**Fix:** implement both ([store guide](guide/store.md#undoing-an-approval-optional-capability)), or use the memory or MongoDB store.

### `TypeError: the store has no revokeSession() method`

**When:** `oauth.revokeSession(sid)` over a store without the optional `sessionRevocation` capability. `assertOAuthStore` refuses a store with one of `revokeSession` and `isSessionRevoked` and not the other.

**Why:** ending a session needs a tombstone and a sweep the required port does not have. Every other call works over such a store, and nothing changed.

**Fix:** implement both ([store guide](guide/store.md#ending-a-session-optional-capability)), or use the memory or MongoDB store.

### `TypeError: revokeSession: sid must be a non-empty string`

**When:** `oauth.revokeSession(sid)` with `undefined`, `null` or `''`, typically a session read that found no session id.

**Why:** there is no session to end, and nothing was written.

**Fix:** pass the `sid` you gave to `approve` or `approveDevice`:

```ts
if (session.sid) await oauth.revokeSession(session.sid);
```

### `TypeError: createOAuthServer: …`

**When:** calling `createOAuthServer()`. The messages are:

- `createOAuthServer: issuer must be an https: URL without a query (http: only for localhost)`; also `…: issuer is not an absolute URL` and `…: issuer must not carry a fragment`.
- `createOAuthServer: resources needs at least one resource` (and a resource key that is not an absolute URL).
- `createOAuthServer: resources["<url>"].scopes is empty: a request must ask for at least one scope, so list what the resource offers`: every resource lists at least one scope.
- `createOAuthServer: lifetimes.refreshTokenMax must not be shorter than lifetimes.refreshToken`.
- `createOAuthServer: lifetimes.refreshReuseGrace must not be longer than 60s`; an invalid duration (`'a while'`, a negative number) names `lifetimes.refreshReuseGrace` too.
- `createOAuthServer: lifetimes.refreshReuseGrace needs a store with claimRefreshReuse()`: the grace counts its tolerated uses in the store. Add the method ([store port](guide/store.md#tolerating-a-spent-refresh-token-optional-capability)), take an adapter that has it, or leave the grace off.
- `createOAuthServer: lifetimes.pushedRequest must not be longer than lifetimes.request` ([entry](#typeerror-createoauthserver-lifetimespushedrequest-must-not-be-longer-than-lifetimesrequest)).
- `createOAuthServer: registration.dynamic.redirectUris needs at least one URI (use "off" to refuse registration)`, or `…redirectUris: a URI <problem>`.
- `createOAuthServer: defaultResource must be one of the resources`: it is compared with the keys of `resources`, exactly.
- `createOAuthServer: tokenResponse must be a function`.
- `createOAuthServer: tokenExchange.policy must be a function` ([entry](#typeerror-createoauthserver-tokenexchangepolicy-must-be-a-function)).
- `metadata documents: timeoutMs and maxBytes must be positive`.

**Why:** the options are checked once, at wiring time, so a bad value fails at startup and not at the first request.

**Fix:**

```ts
const oauth = createOAuthServer({
	store,
	auth,
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read'] } },
	lifetimes: { refreshToken: '30d', refreshTokenMax: '90d' },
});
```

### `TypeError: createOAuthIssuers: …`

**When:** calling `createOAuthIssuers()`, or on the first request of an issuer. The messages are:

- `createOAuthIssuers: resolve must be a function` / `…: build must be a function`: at wiring.
- `createOAuthIssuers: cache.max must be a positive integer`, and a `cache.idle` that is not a duration with its unit (`'1h'`, not `'1 hour'`): at wiring.
- `createOAuthIssuers: resolve must answer null or { issuer, version } with two strings`: `resolve` answered something else (a record without `version`, say), on a request.
- `createOAuthIssuers: build must answer options whose issuer is the resolved issuer`: `build` answered the options of another issuer than the one `resolve` named, on a request. Serving it would let one tenant's cache entry answer another's.
- `createOAuthIssuers: instrument must answer a server of the resolved issuer`: the `instrument` option returned a server whose `issuer` is not the resolved one (a wrapper that rebuilt the server from other options). Return the wrapped server itself, as `instrumentOAuth(server)` does.
- `createOAuthIssuers: endpoints.consentUrl must be a path or an absolute URL`: at wiring, when `endpoints` is a plain object without one.
- `createOAuthIssuers: build must answer a store of its own: this store already serves another issuer`: `build` answered a store object another issuer already uses, on a request. Codes and tokens of one would be valid on the other.

**Why:** the first two groups are checked once, at wiring. The others are mistakes in your `resolve` or `build`, found when a request meets them; they reject that request and the failed build is not kept, so the next request runs `build` again. Without `endpoints` there is no `handle` at all (the type refuses it). A `resolve` or `build` that throws rejects the request too: only a `null` from `resolve` is a 404.

**Fix:**

```ts
const issuers = createOAuthIssuers({
	resolve: (request) => tenants.byHost(request.headers.get('host') ?? ''), // { issuer, version } | null
	build: (tenant) => ({ auth, store: storeFor(tenant), issuer: tenant.issuer, resources }), // same issuer
	endpoints: { consentUrl: '/consent' },
	cache: { max: 100, idle: '1h' },
});
```

### `TypeError: createOAuthEndpoints: …`

**When:** calling `createOAuthEndpoints(oauth, options)`. The messages are:

- `createOAuthEndpoints: consentUrl must be a path or an absolute URL` (empty, or starting with `//`).
- `createOAuthEndpoints: issuer must be an https: URL without a fragment (http: only for localhost)`, or `…must not carry a query`.
- `createOAuthEndpoints: endpoints.<name> is not a path` or `is not an absolute URL`.

**Why:** the endpoint URLs are derived from the issuer and checked once.

**Fix:**

```ts
const endpoints = createOAuthEndpoints(oauth, {
	consentUrl: '/consent', // a path, or https://ui.example.com/consent
	endpoints: { token: '/oauth/token' }, // a path from the origin, or an absolute https: URL
});
```

### `TypeError: the store has no listClients() method` / `limit must be a positive integer`

**When:** `oauth.grants.listClients()`, `listForClient()` or `revokeForClient()`, with a store that lacks the optional `listClients`, `listClientGrants` or `revokeClientGrants`; or a `limit` of `0`, a fraction or a negative number.

**Why:** the three listing methods are optional on the port, so a hand-written store may not have them; paging takes a positive integer.

**Fix:** implement the method ([store guide](guide/store.md#listing-clients-and-a-clients-grants)), or use the memory or Mongo store; pass `limit` as a positive integer (default 50, capped at 500).

### `TypeError: the store has no countClients() method` / `source must be 'registered' or 'metadata'`

**When:** `oauth.grants.countClients()` with a store that lacks the optional `countClients`; or a `source` that is not one of the two client sources (`'dynamic'`, `''`, a number), on the server or on a store.

**Why:** the count is optional on the port, like the listing methods, so a hand-written store may not have it. A source no client can have would count as zero and read as "no client", so it is refused instead.

**Fix:** implement the method ([store guide](guide/store.md#listing-clients-and-a-clients-grants)), or use the memory or Mongo store; pass `{ source: 'registered' }` or `{ source: 'metadata' }`, or no source to count every client:

```ts
const used = await oauth.grants.countClients({ source: 'registered' });
```

### `TypeError: the store has no revokeClientGrants() method`

**When:** `oauth.deleteClient(clientId)` or the standalone `deleteClient(store, clientId)`, with a store that lacks the optional `revokeClientGrants`.

**Why:** `deleteClient` deletes the record and then sweeps the client's grants and tokens; without the sweep it would leave tokens open, so it refuses first and the client is left intact.

**Fix:** implement `revokeClientGrants` ([store guide](guide/store.md#listing-clients-and-a-clients-grants)), or use the memory or Mongo store. Avoid `store.deleteClient` alone as a workaround: it closes no token.

### `TypeError: oauth store: pass an OAuthStore` / `the store has no <method>() method`

**When:** `createOAuthServer()` (or `assertOAuthStore(store)` in your own code), with a value that is not a store, or an adapter missing a port method.

**Why:** the store is checked against the full port at wiring time. A database adapter written by hand or an older adapter version lacks a method the port now has. `revokeGrantsByResource()` was added in 0.4.0: a custom store, or an adapter older than it, must implement it.

**Fix:**

```ts
import { createMemoryOAuthStore } from '@softistx/janus-oauth';

const store = createMemoryOAuthStore(); // or the database adapter's factory, awaited if it is async
```

Update the adapter to the same version as this package.

### `TypeError: rotateSigningKeys: every must be longer than lead`

**When:** `rotateSigningKeys()` with an `every` that is not longer than `lead`. A bad duration (`lead: 'soon'`) is a `TypeError` naming the option.

**Why:** a key is replaced `every` after it started signing, and its successor is published `lead` before that. With `every <= lead` the successor would be due before the current key had signed.

**Fix:**

```ts
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h', every: '90d' });
```

### `TypeError: signing key store: pass a SigningKeyStore` / `the store has no <method>() method`

**When:** `assertSigningKeyStore(store)`, with a value that is not a signing-key store or an adapter missing `findKeys`, `findCurrentKey`, `findPublicKeys`, `insertKey`, `promote` or `retire`.

**Why:** the port is checked at wiring time. `OAuthStore` and `SigningKeyStore` are two ports: the memory OAuth store does not hold keys.

**Fix:**

```ts
import { createMemorySigningKeys } from '@softistx/janus-oauth';

const keys = createMemorySigningKeys(); // or the database adapter's factory
```

### The JWKS shows no key, or a key you retired is gone

**When:** `publicJwks()` answers `{ keys: [] }`, or a token signed by a retired key no longer verifies.

**Why:** nothing has run `rotateSigningKeys()` yet (the first run inserts the first key), or a retired key passed its `publishUntil`, which is `retireAfter` after it was retired.

**Fix:** run the rotation step once at start-up and then on a schedule, and set `retireAfter` to at least the longest access token lifetime.

### `TypeError: <what> is not a sha256 hex hash — a store holds hashes, never a code or a token (hashOAuthSecret)`

**When:** calling a method of `createMemoryOAuthStore()` directly (a test or an adapter) with a plain code or token.

**Why:** the store never holds a secret; the server hashes first. The memory store checks it so a test cannot pass where a database adapter would leak.

**Fix:**

```ts
import { hashOAuthSecret } from '@softistx/janus-oauth';

await store.consumeOAuthCode(hashOAuthSecret(code), new Date());
```

### `TypeError: authenticate: resource is not one of the resources given to createOAuthServer`

**When:** `oauth.authenticate(request, { resource })`.

**Why:** the resource must be a key of `resources`, written the same way (see the trailing slash above).

**Fix:** pass the exact key.

### `TypeError: createOAuthServer: accessTokens.format must be 'opaque' or 'jwt' (with keys)`

**When:** `createOAuthServer({ accessTokens })` with a format that is not `'opaque'` or `'jwt'`, or `'jwt'` with no `keys`. TypeScript refuses both before it runs; plain JavaScript reaches this.

**Why:** JWT access tokens are signed with the keys of a `SigningKeyStore`; there is nothing to sign with otherwise.

**Fix:**

```ts
createOAuthServer({ auth, store, issuer, resources, accessTokens: { format: 'jwt', keys: createMemorySigningKeys() } });
```

### `TypeError: createOAuthServer: accessTokens.keys: the store has no <method>() method`

**When:** `accessTokens.keys` is not a `SigningKeyStore` (the `OAuthStore` is a different port) or an adapter lacks `findKeys`, `findCurrentKey`, `findPublicKeys`, `insertKey`, `promote` or `retire`.

**Why:** the port is checked at wiring time.

**Fix:** pass `createMemorySigningKeys()` or the database adapter's factory.

### `TypeError: createOAuthEndpoints: introspection.authorize must be a function`

**When:** wiring, with `introspection` given and `authorize` anything but a function (`true`, a secret string).

**Why:** the endpoint authenticates the caller as a confidential client first; `authorize` then decides which tokens that client may ask about. A missing check would leave the endpoint open or dead, so it is refused at wiring.

**Fix:** pass a function from the request and the authenticated client to `true`, `false` or `{ resources }`:

```ts
createOAuthEndpoints(oauth, {
  consentUrl: '/consent',
  introspection: { authorize: (_request, client) => client.id === gatewayId && { resources: [mcpUrl] } },
});
```

### `temporarily_unavailable`: `createOAuthServer: no current signing key: run rotateSigningKeys before issuing JWT access tokens`

**When:** the token endpoint (`exchange`, a code or refresh grant) with JWT access tokens on, before any key exists, or after the current key was retired and nothing replaced it.

**Why:** a JWT is signed with the `current` key. The error is a `NoSigningKeyError`, an `OAuthError` of code `temporarily_unavailable` and `status` 503: `createOAuthEndpoints()` answers `503 { "error": "temporarily_unavailable" }`, and a code that was presented is not spent, so the client can retry.

**Fix:** run the rotation step at start-up and then on a schedule. A host that builds the server by hand can test `error instanceof NoSigningKeyError` instead of wrapping the key store:

```ts
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' });
```

### A JWT access token is refused by `authenticate` although it was fine before

**When:** `oauth.authenticate()` answers `null` for a JWT that carries a store record.

**Why and fix, by cause:**

- its key (`kid`) left the JWKS: `retireAfter` is shorter than the token's lifetime, or the key was retired by hand. Set `retireAfter` to at least `lifetimes.accessToken`; the client refreshes and gets a token signed by the new key.
- `exp` passed: the token is spent. The client refreshes.
- `iss` differs: the issuer given to `createOAuthServer` changed. Keep it stable; tokens of the old issuer must be reissued.
- `typ` is not `at+jwt`, or the algorithm is not the key's: not a token this server signed. Nothing to fix; refuse it.

A key record whose public JWK is corrupt does not give `null`: it throws, so fix the adapter's stored key.

---

## Consent

### `TypeError: approve: amr must be an array of strings`

**When:** `oauth.approve(who, id, { amr })` with `amr` a string, an array holding a non-string, or an object.

**Why:** `amr` (RFC 8176) lands in the ID Token; it is checked before the authorization request is consumed, so the request stays usable.

**Fix:** pass `amr: ['pwd', 'otp']`.

`approveDevice` says `approveDevice: amr must be an array of strings` for the same mistake.

### `TypeError: approve: sid must be a non-empty string`

**When:** `oauth.approve(who, id, { sid })` with `sid` an empty string or not a string. `approveDevice` throws the same with its own name: `TypeError: approveDevice: sid must be a non-empty string`.

**Why:** `sid` lands in the ID Token and names the session for Back-Channel Logout; it is checked before the authorization request (or the device code) is consumed, so the request stays usable. An empty `session.id` of the `Authenticated` is treated as no `sid`, not refused.

**Fix:** leave `sid` out, so the janus `session.id` of the `Authenticated` is used, or pass that `session.id`.

### `TypeError: approve: freshWithin is set, so pass the Authenticated`

**When:** `oauth.approve(...)` with a bare user while `freshWithin` is set.

**Why:** the freshness is read from the session, so the server needs the `Authenticated` that `consent()` or `auth.authenticate()` answered.

**Fix:**

```ts
const consent = await oauth.consent(request, requestId);
if (consent?.signedIn) {
	// pass signedIn itself, not signedIn.user
	await oauth.approve(consent.signedIn, requestId, { scopes });
}
```

### `TypeError: approve: bound must be { type, id }, a type of 1 to 64 characters and an id of 1 to 200`

**When:** `oauth.approve(who, id, { bound })` with a `bound` that is not an object, or whose `type` is empty or longer than 64 characters, or whose `id` is empty or longer than 200, or either holds a NUL or a lone surrogate. `grants.list`, `revokeAllBound` and `listBound` do not throw for a bad shape: they match nothing.

**Why:** a bound is stored on the grant by every store, so it has one shape. It is checked before the request is consumed, so the request stays pending.

**Fix:** pass `bound: { type: 'workspace', id: workspace.id }`, or leave `bound` out for a grant bound to none.

### `TypeError: approve: the store does not implement listBoundGrants, so it cannot keep a grant's bound object`

**When:** `oauth.approve(who, id, { bound })` or `oauth.grants.listBound(bound)` on a store without the optional `listBoundGrants`; the text starts with `approve:` or `grants.listBound:`.

**Why:** a store without the capability would drop the bound and leave a grant that looks unbound, so the server refuses instead.

**Fix:** use a store that implements `listBoundGrants` (the memory store and `@softistx/janus-oauth-mongo` do; after upgrading the MongoDB store, run its sync before deploying, or its earlier validator refuses the `bound` field), or stop passing `bound`. Third-party adapters: see [the store guide](guide/store.md#bound-grants-optional-capability).

### `BAD_USER_INPUT` and `FORBIDDEN` from `approveOAuthRequest` with `bound`

**When:** the GraphQL mutation `approveOAuthRequest(id, bound: { type, id })`:

| Message | Code | Why |
| --- | --- | --- |
| `This server does not bind access to an object` | `BAD_USER_INPUT` | `oauthResolvers` has no `bound` option |
| `bound must be a type of 1 to 64 characters and an id of 1 to 200` | `BAD_USER_INPUT` | the shape is wrong |
| `This consent must name the object it binds access to` | `BAD_USER_INPUT` | `bound.required` is set and the mutation sent none |
| (`FORBIDDEN`, 403) | `FORBIDDEN` | `bound.allowed(viewer, bound, ctx)` answered `false` |

**Why:** the server cannot know which objects a viewer may use; your `allowed` check decides, and the request stays pending on every refusal.

**Fix:**

```ts
oauthResolvers({ oauth, bound: { allowed: (viewer, bound, ctx) => can(ctx, 'use', bound) } });
```

### `Send an API key or an OAuth access token as Authorization: Bearer <token>. Sessions are not accepted here.`

**When:** a `bearerCaller` answers 401 `unauthenticated` with this message: the request had no `Authorization: Bearer` header, or its bearer was a janus session token.

**Why:** an API that `bearerCaller` guards takes only API keys and OAuth access tokens; a browser session is for your own screens. The 401 carries the `WWW-Authenticate` challenge so an MCP client can start the OAuth flow.

**Fix:** send an API key or an access token; serve session callers on another route.

### `The token is unknown, expired, revoked or for another resource.`

**When:** a `bearerCaller` answers 401 `invalid_token`: the bearer is neither a known API key nor an access token this server issued for `resource`.

**Why:** the access token lapsed or was revoked (a rebind or unbind of its grant revokes it too), or it was issued for another resource URL than `protectedResource({ resource })`.

**Fix:** the client refreshes or re-authorizes; check that `resources` of `createOAuthServer()` and the `protectedResource()` URL are the same string.

### `The sign-in store cannot answer. Retry shortly.`

**When:** a `bearerCaller` answers 503 `unavailable` with `retry-after: 5`.

**Why:** the janus store or the OAuth store threw a `StoreFailure` (an outage). Any other error is rethrown, not answered.

**Fix:** look at the store's health; the client retries.

### `STEP_UP_REQUIRED` on `approve`

**When:** the user opens the consent screen with a session that proved who they are longer ago than `freshWithin`, or an administrator runs `adminRevokeConnectedApp` with a session older than `adminFreshWithin` (GraphQL option, off by default).

**Why:** consent needs a fresh session. The server throws `StepUpRequiredError` from `@softistx/janus` (code `STEP_UP_REQUIRED`, HTTP 403) and nothing is decided.

**Fix:** have the UI ask for a step-up (password or second factor), then run `approve` again with the refreshed session. The pending request stays valid until it lapses. For the admin revoke, run the step-up and retry the mutation; nothing was revoked.

### `invalid_scope`: `allow at least one scope, or deny the request`

**When:** `approve` or `approveDevice` with `scopes: []` (GraphQL: `approveOAuthRequest` with `scopes: []` answers `BAD_USER_INPUT` unless a detail is allowed, that is `authorizationDetails` omitted on a request that asked for details, or a non-empty selection; `approveOAuthDeviceRequest` answers `BAD_USER_INPUT` before the code is looked up only for `scopes: []` with no non-empty `authorizationDetails` selected, whatever the code, and `NOT_FOUND` when the server then finds nothing allowed: see [the device entry](#invalid_scope-allow-at-least-one-scope-or-authorization-detail-or-deny-the-request-approvedevice)).

**Why:** an empty consent used to narrow the user's standing grant to nothing, revoke its tokens and then fail. It is refused before anything is decided, so the request stays pending and the grant keeps its tokens.

**Fix:** to refuse, call `deny` / `denyDevice` (`denyOAuthRequest`). To allow everything asked, omit `scopes` (or pass `null` in GraphQL); do not map an empty checklist to `[]`.

### `TypeError`: `deny: \`<error>\` is not an authorization error`

**When:** `deny(requestId, { error })` with a code outside `DenyError` (for example `invalid_grant`).

**Why:** only the errors an authorization response may carry are redirected to the client. The request stays pending.

**Fix:** pass `access_denied`, `unmet_authentication_requirements`, `login_required`, `consent_required`, `interaction_required` or `temporarily_unavailable`.

### `Unexpected error.` on `approveOAuthRequest` with a scope that was not asked for

**When:** `@softistx/janus-oauth` 0.1.x, a GraphQL server on Yoga's default error masking: the mutation answers HTTP 400 with `extensions.code: 'INTERNAL_SERVER_ERROR'` and the message `Unexpected error.`.

**Why:** a masking artifact. The real error is `BAD_USER_INPUT` (the scope was not asked for), but the error carried an `originalError` that was not a `GraphQLError`, so Yoga masked it.

**Fix:** update to the patched version, which answers `BAD_USER_INPUT` under any masking. Meanwhile, wire `janusMaskError()` from `@softistx/janus-graphql` as `maskedErrors.maskError`.

### `invalid_request`: `the authorization request is unknown, already decided, or lapsed`

**When:** `approve` with a request id that was decided, expired (default 10 minutes) or never existed. A double-submitted consent decides once.

**Why:** a request is consumed atomically by its first decision.

**Fix:** restart from `/authorize`; lengthen `lifetimes.request` if users are slow.

## Authorization details (RFC 9396)

`/authorize`, `/par`, consent, the token endpoint (code and refresh grants), JWT
access tokens, introspection and the resource read `authorization_details`; token
exchange inherits and narrows them; the device flow asks for and narrows them too (see the
[guide](guide/authorization-details.md)).
Refusals at `/authorize` are redirected, at `/par` answered as JSON.

### `invalid_authorization_details`: `authorization_details is longer than 4096 bytes` / `... 8192 bytes` / `is nested deeper than 8 levels` / `holds more than 16 details` / `writes a key twice in one object` / `holds a number outside the safe range`

**When:** the parameter breaks one of the fixed limits: 4096 bytes at `/authorize`, 8192 elsewhere (bytes, not characters), 8 levels of nesting, 16 details, a key written twice in one object, or a number that is not finite or is past `Number.MAX_SAFE_INTEGER` (`1e400`, `12345678901234567890`).
**Why:** each is a way two parsers read the same text differently, or a way to make the request big. The description never quotes what the client sent.
**Fix:** send fewer or smaller details; write numbers as strings when they exceed 2^53; do not repeat a key. A request too big for a URL goes to `/par` (8 KiB).

### `invalid_authorization_details`: `authorization_details is not valid JSON` / `must be a non-empty JSON array` / `authorization_details[0] must be a JSON object`

**When:** the parameter is not JSON, is `{}`, `[]` or a string, or an element is not an object.
**Why:** RFC 9396 §2 wants a JSON array of objects.
**Fix:** `authorization_details=[{"type":"payment","amount":12.5,"currency":"EUR"}]`, URL-encoded in a query.

### `invalid_authorization_details`: `authorization_details[0].type must be a string of 1 to 64 characters`

**When:** a detail has no `type`, a numeric one, an empty one or one over 64 characters.
**Fix:** give every detail a string `type` the resource declares.

### `invalid_authorization_details`: `authorization_details[0].type is not offered for this resource`

**When:** no `resources[url].authorizationDetails` of the request's resource declares that `type`.
**Fix:** declare it, or send a type the metadata lists in `authorization_details_types_supported`:

```ts
resources: { 'https://api.example.com/pay': { scopes: ['read'], authorizationDetails: { payment: { schema } } } },
```

### `invalid_authorization_details`: `authorization_details[0].type is not one this client may use`

**When:** the type is declared, but the client did not opt into it.
**Why:** the client's `authorizationDetailsTypes` is never implied: absent or `[]` means none.
**Fix:** list the type when the client is made (a client already stored needs its record updated):

```ts
await oauth.createClient({ name: 'Bank app', redirectUris: [callback], authorizationDetailsTypes: ['payment'] });
```

### `invalid_authorization_details`: `authorization_details[0].locations must be exactly the request's resource`

**When:** a detail carries `locations` that is not the one-element list of the request's `resource`, or its type's schema answers such a `locations` (the check runs on the schema's output, the value that is stored).
**Why:** a token is for one resource.
**Fix:** drop `locations`, or send `["https://api.example.com/pay"]`.

### `invalid_authorization_details`: `authorization_details[0] does not match its type's schema (1 issue)`

**When:** the detail fails the Standard Schema the resource declared. The count is the schema's issue count; no value is quoted.
**Fix:** read the schema you wrote (`amount` positive, `currency` three letters, no extra field with `z.strictObject`).

### `invalid_request`: `authorization_details is not supported by this server`

**When:** a request carries `authorization_details` and no resource declares a type.
**Fix:** declare at least one type on a resource (`resources[url].authorizationDetails`), or stop sending the parameter.

### `invalid_authorization_details`: `authorization_details is repeated`

**When:** the parameter appears twice in the query or body.
**Fix:** send it once, as one JSON array.

### `invalid_scope`: `scope or authorization_details is required: ask for at least one scope this resource offers, or an authorization detail`

**When:** a request for a resource that declares types has neither a scope nor a detail. (On a resource with no type the older `scope is required: ask for at least one scope this resource offers` stays.)
**Fix:** send a scope, or an `authorization_details` array.

### `invalid_authorization_details`: `a detail was not asked for: a user may allow fewer details, never more or other ones`

**When:** `approve` is given an `authorizationDetails` element that is not, in canonical form, one of the request's (an extra detail, or an `amount` changed). The request stays pending.
**Why:** a consent may only narrow what the client asked for and the server validated.
**Fix:** pass elements of `view.authorizationDetails` (or omit the option to allow all).
**In GraphQL:** `approveOAuthRequest(authorizationDetails:)` answers `BAD_USER_INPUT` for this, and for a selection that is not a JSON array of objects or breaks the input limits (its message names the shape, never a value); the request stays pending. `approveOAuthDeviceRequest` answers `NOT_FOUND`, as for an unasked scope.

### `invalid_authorization_details` from `beforeApprove` (your own message)

**When:** `oauthResolvers({ beforeApprove })` throws `new OAuthError('invalid_authorization_details', message)` for an approval, in `approveOAuthRequest` or `approveOAuthDeviceRequest`. Nothing was decided and the request stays pending.
**Why:** the hook refused it, typically because a requested detail is no longer one your application offers.
**Fix:** let the user deny the request, or have the client ask again with supported details. In GraphQL the answer is `BAD_USER_INPUT` (400) with your message; throw a GraphQL error instead to choose the code. Any other `OAuthError` thrown from the hook answers `NOT_FOUND`.

### `invalid_scope`: `allow at least one scope or authorization detail, or deny the request`

**When:** the request asked for details and `approve` allows no scope and no detail.
**Fix:** `deny` to refuse, or allow at least one.

### `TypeError: approve: authorizationDetails must be an array`

**When:** `approve` got an `authorizationDetails` that is not an array.

### `TypeError: approve: the store (<Class>) did not keep the authorizationDetails of a grant: ...` (`approveDevice:` for a device approval) / `authorize: the store (<Class>) did not keep the authorizationDetails of an authorization request: ...`

**When:** the server wrote a request or a grant with details (or replaced a grant's details) and the store read it back with others.
**Why:** a store that rebuilds records field by field and forgot `authorizationDetails` would silently widen a transaction-scoped grant. The message names the store's class and no value.
**Fix:** keep the field on `insertAuthorizationRequest`/`findAuthorizationRequest` and `upsertGrant`/`restoreGrant`/`findGrant` (set, replace and remove); run the [conformance cases](guide/store.md#authorization-details).

### `invalid_authorization_details`: `authorization_details must be a subset of what the code carries` (or `the refresh token carries`)

**When:** `/token` got an `authorization_details` with an element that is not, in canonical form, one the code or the refresh token holds. On a refresh nothing is spent: the refresh token stays usable, so retry with a subset or without the parameter.
**Why:** the token endpoint may only narrow (RFC 9396 section 6.1). The comparison is against the details the code holds that the grant still allows, and a non-subset **spends the code** (a malformed, undeclared or schema-invalid parameter does not: it is refused first).
**Fix:** send elements of the details the user allowed, or omit the parameter to get them all; after a non-subset the code is gone, so start a new authorization.

### `invalid_request`: `authorization_details is not supported by this server`

**When:** `/token` got `authorization_details` while no resource declares a type.
**Fix:** declare `resources[url].authorizationDetails`, or drop the parameter.

### `invalid_grant`: `the grant no longer allows any scope or authorization detail of this code` (`token` on a refresh; `scope` only when no detail is involved)

**When:** the grant lost, since the consent, every scope and every detail the code carries.
**Why:** a token is live on a scope or a detail; with neither left there is nothing to issue.
**Fix:** start a new authorization.

### `the session was ended`

**When:** `invalid_grant` at `/token` (code exchange, device poll or refresh), or `invalid_request` from `approve` and `approveDevice`.

**Why:** `oauth.revokeSession(sid)` was called for the session this request belongs to, while the request was running or within the 24 h the `sid` stays refused. Nothing it stored is left alive. The grant stays, and so do the tokens of other sessions.

**Fix:** sign the user in again: a new session has a new `sid`. If the session was not over, do not call `revokeSession` for it.

A `/token` request made after the call usually gets the uniform `invalid_grant` instead, since its code or token is already deleted or revoked.

### `invalid_grant`: `the refresh token was already used; the grant is revoked`

**When:** `/token` with `grant_type=refresh_token` (400), with a refresh token that was already rotated. The HTTP answer is the uniform "the authorization grant is invalid, expired or revoked"; `onError` sees this message.
**Why:** a spent refresh token is a stolen one or a client that lost its answer, so the whole grant is revoked (RFC 9700 §4.14) and `oauth.refresh.reused` is reported. A client that refreshes twice at once with one token does this to itself. With `lifetimes.refreshReuseGrace`, it is also the 21st use of one spent token inside the window: a client racing itself needs far fewer, so look for a retry loop or a copied token.
**Fix:** sign the user in again, and make the client store each new refresh token and send one refresh at a time (one in-flight refresh per session, shared by its tabs and processes). If it cannot (two instances of one back end serving side by side during a rolling deploy share no lock), set `lifetimes.refreshReuseGrace` to a few seconds, knowing that a stolen token used inside that window is not detected ([guide](guide/refresh-and-grants.md#a-grace-for-concurrent-refreshes)).

### `invalid_grant` on a code, refresh token or device code issued before the user revoked, then approved again

**When:** a user revokes an application, approves it again, and a code, a refresh token or a device code from before the revocation is presented.
**Why:** a revocation is final for what was issued before it. Approving again opens a new grant under a new id, so nothing issued under the revoked grant stands again; a narrower or differently bound consent does the same. A store that re-opened the revoked row under its old id would revive them.
**Fix:** start a new authorization. A custom store must not clear `revokedAt` in `upsertGrant`: it replaces a revoked grant by a new one (the `grants.upsertReplacesRevoked` conformance case).

### `TypeError: token: the store (<Class>) did not keep the authorizationDetails of an access token / a refresh token ...`

**When:** the token endpoint read back an access token or a refresh token that should hold details and they were missing. A code is not read back; the `codes.authorizationDetailsRoundTrip` conformance case checks the store keeps its details.
**Why:** a store that rebuilt records field by field and forgot `authorizationDetails` would issue a wider token. The message names the class and no value.
**Fix:** keep the field on `insertAccessToken`/`findAccessToken` and `insertRefreshToken`/`rotateRefreshToken`/`findRefreshToken`; run the [conformance cases](guide/store.md#authorization-details).

### `TypeError: createOAuthServer: the tokenResponse hook returned "authorization_details", a standard token field it may not set` / `createOAuthServer: accessTokens.claims cannot set the reserved claim 'authorization_details'`

**When:** a hook returned `authorization_details` (a reserved claim and a standard token field).
**Fix:** read `context.authorizationDetails` and leave the field out of the hook's answer.

### `TypeError: authorizationDetails: a type schema must answer an object that keeps its type`

**When:** a declared schema's output is not an object, or its `type` differs from the detail's.
**Why:** a bug in the application's schema (a transform that drops or renames `type`), so it is a `TypeError`, not a refusal.
**Fix:** keep `type` in the output (`z.literal('payment')`).

### `TypeError: createOAuthServer: resources["<url>"].authorizationDetails ...`

**When:** `createOAuthServer` is called with `authorizationDetails` that is not an object (`must be an object of types`), a type name of 0 or over 64 characters (`a type name must be 1 to 64 characters`), a type with no Standard Schema (`["payment"].schema must be a Standard Schema`), or a resource with no scope and no type (`resources["<url>"].scopes is empty: ...`).
**Fix:** `authorizationDetails: { payment: { schema } }` with a Zod, Valibot or ArkType schema; list `scopes`, or declare a type.

### `TypeError: createClient: authorizationDetailsTypes lists a type no resource declares (resources[url].authorizationDetails of createOAuthServer)` / `authorizationDetailsTypes must be a list of strings`

**When:** a client lists a type no resource declares, or the list is not strings.
**Fix:** declare the type on a resource first; pass `['payment']`.

### `invalid_client_metadata`: `authorization_details_types is not offered to dynamically registered clients`

**When:** a dynamic registration request, or a client metadata document (`authorization_details_types is not offered to clients known by a metadata document`), sets `authorization_details_types`.
**Fix:** drop the field; make the client with `oauth.createClient({ authorizationDetailsTypes })`.

### `TypeError: an authorization detail holds a number outside the safe range`

**When:** `canonicalAuthorizationDetails()` (or the server's own canonical form) or a detail compare meets `NaN`, an infinity or a number past `Number.MAX_SAFE_INTEGER`.
**Fix:** hold such values as strings.

## Device authorization

The device grant ([guide](guide/device.md)); every refusal is an `OAuthError`, status 400.

### `unauthorized_client`: `this client is not registered for the device authorization grant`

**When:** `POST /device_authorization`, or a device poll at `/token`.
**Why:** a client takes the device grant only by listing `urn:ietf:params:oauth:grant-type:device_code` in its `grantTypes`; it is never implied, and a client with no `grantTypes` takes `authorization_code` and `refresh_token` only.
**Fix:**

```ts
await store.upsertClient({ ...client, grantTypes: [...(client.grantTypes ?? ['authorization_code', 'refresh_token']), 'urn:ietf:params:oauth:grant-type:device_code'] });
// or register it with the URN: oauth.createClient({ …, grantTypes: ['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'] })
```

### `unsupported_grant_type`: `the device authorization grant is not enabled on this server`

**When:** a poll with the device `grant_type`, or a call of `authorizeDevice`, `deviceRequest`, `approveDevice`, `denyDevice` or `exchangeDeviceCode`. `POST /device_authorization` itself is a 404 (no route), and the GraphQL fields answer `NOT_FOUND`.
**Why:** `deviceAuthorization` is not set on `createOAuthServer`.
**Fix:** `createOAuthServer({ …, deviceAuthorization: { verificationUri: 'https://id.example.com/device' } })`.

### `TypeError: createOAuthServer: deviceAuthorization needs a store with the OAuthDeviceAuthorizations capability (insertDeviceAuthorization, findDeviceAuthorization, decideDeviceAuthorization, pollDeviceAuthorization)`

**When:** calling `createOAuthServer()` with `deviceAuthorization` over a store that has none of the four methods. A store with only some is refused earlier, by `assertOAuthStore`, naming the missing one.
**Why:** the capability is optional and all-or-none; the server will not start a grant its store cannot keep.
**Fix:** use `createMemoryOAuthStore()` (tests) or `@softistx/janus-oauth-mongo`, or implement the four methods and run the `device` group of the conformance suite ([store](guide/store.md#device-authorizations-optional-capability)). A `deviceAuthorization.verificationUri` that is not an absolute URL, or has a fragment, is a `TypeError` too (`createOAuthServer: deviceAuthorization.verificationUri is not an absolute URL`).

### `TypeError: lifetimes.devicePollInterval: a duration must be above zero`

**When:** `createOAuthServer()` with `lifetimes.devicePollInterval` (or `lifetimes.deviceCode`) of `0`, `'0s'` or negative; the message names the option and says whether it is a string or a number of milliseconds ("a duration in milliseconds must be a finite number above zero").
**Why:** a zero interval would let a device poll without waiting, and a zero lifetime would expire every code at once.
**Fix:** leave them unset (`'5s'` and `'10m'`) or give a positive duration: `lifetimes: { devicePollInterval: '5s', deviceCode: '10m' }`.

### `invalid_client_metadata`: `grant_types: the device authorization grant is not offered to dynamically registered clients`

**When:** `POST /register` (or `oauth.registerClient()`) with the device URN in `grant_types`.
**Why:** an anonymous client could put a device code of its choosing in front of your users, so the server refuses it unless you opt in.
**Fix:** `createOAuthServer({ …, deviceAuthorization: { verificationUri, dynamicClients: true } })`, or create the client yourself with `oauth.createClient({ grantTypes: [...] })`.

### `invalid_client_metadata`: `grant_types: a client needs authorization_code, or the device authorization grant where the server offers it`

**When:** `POST /register` with `grant_types` that holds neither `authorization_code` nor an offered device URN (`['refresh_token']`, `[]`), redirect URIs or not.
**Why:** such a client could use no grant here, so the registration is refused instead of recording an inert client. Only the device grant needs no redirect, and only where `deviceAuthorization.dynamicClients` is on.
**Fix:** add `authorization_code` (with `redirect_uris`), or enable `dynamicClients` and include the device URN.

### `expired_token` and `invalid_grant` on a device poll

**When:** the device polls `/token` and gets `expired_token` ("the device code has lapsed"), or `invalid_grant` whose description is the uniform "the authorization grant is invalid, expired or revoked".
**Why:** `expired_token` means the codes lapsed (10 minutes by default, `lifetimes.deviceCode`) before the tokens were handed over: start again from `/device_authorization`. `invalid_grant` is an unknown device code, one of another client or resource, or one **already used**: the tokens are handed over once, and a second poll with the same code answers `invalid_grant` even after it lapsed, and revokes the grant the first one opened, as for a replayed authorization code. `onError` receives the real descriptions ("the device code is unknown", "the device code was already used").
**Fix:** the device must stop polling on both and restart the flow; never retry a code that was answered. A client that lost the response of the successful poll must start again.

### `slow_down`: `polled too fast: wait N seconds between polls`

**When:** the device polls `/token` and always gets `slow_down` ("polled too fast: wait N seconds between polls").
**Why:** it polled before the interval had passed. Each `slow_down` raises the stored interval by 5 s (`OAUTH_DEVICE_SLOW_DOWN_MS`), for that request, so a client that keeps its first `interval` sees `N` grow. A poll that comes too early also counts as a poll: the wait restarts from it.
**Fix:** wait `interval` seconds between polls, and add 5 s to your interval on every `slow_down`.

### `authorization_pending`: `the user has not decided yet`

**When:** every poll, until the user decides.
**Why:** it is not an error to fix: the user has not approved or denied yet.
**Fix:** keep polling at `interval` seconds until `expires_in` has passed. If the user says they approved, check that your page called `approveOAuthDeviceRequest` (or `approveDevice`) with the code the device showed, and that the poll names the same `client_id` and `resource`.

### `invalid_request`: `the user code is unknown, already decided, or lapsed`

**When:** `approveDevice` or `denyDevice`; in GraphQL the same case is `NOT_FOUND`, "The authorization request was not found", for every miss (also an unasked scope or authorization detail on approve, and an empty consent after the lookup).
**Why:** the code was mistyped, lapsed, decided already (a double submit decides once), or its request is another server's. `deviceRequest` answers `null` in these cases.
**Fix:** ask the user to read the code again, or the device to start a new request. If real users meet it often, check that your page does not add characters: dashes, spaces and case are ignored, other characters are not.

### `TypeError: approveDevice: freshWithin is set, so pass the Authenticated that consent() or auth.authenticate() answered, not a bare user`

**When:** `approveDevice(user, …)` on a server with `freshWithin`.
**Fix:** pass the `Authenticated` of the signed-in session, as for [`approve`](#typeerror-approve-freshwithin-is-set-so-pass-the-authenticated); a stale session throws `StepUpRequiredError` ([`STEP_UP_REQUIRED`](#step_up_required-on-approve)), which `approveOAuthDeviceRequest` answers too.

### `invalid_authorization_details` at the device endpoint: `authorization_details is longer than 8192 bytes` / `authorization_details[0].type is not offered for this resource` / `... is not one this client may use`

**When:** `POST /device_authorization` (`oauth.authorizeDevice()`) carries `authorization_details` that breaks a limit, names a type the resource does not declare, or one the client's `authorizationDetailsTypes` does not list. The checks are the ones of `/par`, with the 8 KiB cap.
**Fix:** send at most 8 KiB and only declared types, and list the types on the client (`createClient({ authorizationDetailsTypes })`). The refusal names a shape, never a value.

### `invalid_authorization_details`: `a detail was not asked for: a user may allow fewer details, never more or other ones` (`approveDevice`)

**When:** `approveDevice(who, userCode, { authorizationDetails })` names a detail the device authorization did not ask for, or one that was changed. The code stays pending.
**Fix:** pass elements of `deviceRequest(userCode).authorizationDetails` (a subset); omit the option to allow all.

### `invalid_scope`: `allow at least one scope or authorization detail, or deny the request` (`approveDevice`)

**When:** the approval allows no scope and no detail.
**Fix:** to refuse, call `denyDevice(userCode)`.
**In GraphQL:** `approveOAuthDeviceRequest` with `scopes: []` and no selected detail (no `authorizationDetails`, or `"[]"`) is `BAD_USER_INPUT` with this message, before the code is looked up and whatever the code, so it does not tell a live code from a dead one. Any other case this error covers after the lookup (for example `authorizationDetails: "[]"` with `scopes` omitted on a request that asked only for details) is `NOT_FOUND`, like an unasked scope or detail. A request that asked only for details is approved by omitting `scopes`, or with `scopes: []` and a non-empty selection.

### The `authorizationDetails` argument of `approveOAuthDeviceRequest`

The nine entries below share one shape. The argument is a JSON array string of the details to allow, read with the limits of every authorization details input (8 KiB, 16 details, 8 levels, no repeated key, numbers in the safe range). The message gives the shape, never a value, and nothing is decided: the request stays pending.

**Fix, for all of them:** send `JSON.stringify` of elements taken from `oauthDeviceRequest`'s `authorizationDetails` (a subset), or omit the argument to allow all of them. `"[]"` allows no detail.

```ts
const view = await oauth.deviceRequest(userCode);
// variables of the mutation: allow the first detail only
const variables = { userCode, details: JSON.stringify(view.authorizationDetails.slice(0, 1)) };
```

### `BAD_USER_INPUT`: `authorizationDetails is longer than 8192 bytes` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: the string is over 8 KiB.

### `BAD_USER_INPUT`: `authorizationDetails is nested deeper than 8 levels` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: arrays or objects nest past 8 levels.

### `BAD_USER_INPUT`: `authorizationDetails writes a key twice in one object` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: an object repeats a key.

### `BAD_USER_INPUT`: `authorizationDetails holds a number outside the safe range` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: a number is not finite or past 2^53 - 1.

### `BAD_USER_INPUT`: `authorizationDetails is not valid JSON` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: the string does not parse.

### `BAD_USER_INPUT`: `authorizationDetails must be a non-empty JSON array` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: the string is JSON but not an array.

### `BAD_USER_INPUT`: `authorizationDetails holds more than 16 details` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: the array has over 16 elements.

### `BAD_USER_INPUT`: `authorizationDetails[0] must be a JSON object` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: an element is not an object.

### `BAD_USER_INPUT`: `authorizationDetails[0].type must be a string of 1 to 64 characters` (`approveOAuthDeviceRequest`)

**When:** the `authorizationDetails` argument: an element has no `type`, or a wrong one.

### `TypeError: an authorization detail holds a value that is not JSON (type Date)`

**When:** a type's schema answered a detail holding a `Date`, a function, a `Map`, a `Set`, a bigint, a symbol, an `undefined` in a list or a class instance.
**Why:** a detail is compared and stored as canonical JSON, and such a value has no faithful text. The message names the type, never the value.
**Fix:** make the schema answer plain JSON (transform the `Date` to an ISO string).

### `TypeError: authorizeDevice: the store (<Class>) did not keep the authorizationDetails of a device authorization: ...`

**When:** a store's `insertDeviceAuthorization`, `decideDeviceAuthorization` (`approveDevice:` in the message, read back after the decision) or `findDeviceAuthorization` dropped or changed the record's `authorizationDetails`; without the check, the user would approve a plain scope request.
**Fix:** keep the field, as the conformance case `device.authorizationDetailsDecision` checks.

## Pushed authorization requests

Pushed authorization requests ([guide](guide/par.md)); every refusal is an `OAuthError`, status 400 (401 for `invalid_client`).

### `invalid_request_uri`: `request_uri is unknown, already used, or lapsed`

**When:** `GET /authorize?client_id=…&request_uri=…`. The error is shown (JSON 400 or your `errorPage`), never redirected. Also `pushed authorization requests are not enabled` when the server has no `pushedAuthorizationRequests`, and an `/authorize` call that carries a stray `request_uri` for any other reason fails the same way.
**Why:** a `request_uri` works once and lives `lifetimes.pushedRequest` (60 s by default). It was used already (a browser reload, a double click, a prefetch), lapsed before the user arrived, was pushed by another client than the `client_id` sent, was never issued by this server, or the client's redirect URI changed since the push. A store failure while redeeming also spends it.
**Fix:** the client pushes again and sends the user to the new `request_uri` at once. Do not reuse a `request_uri`, and keep the push and the redirect close together. If it lapses too often for slow clients, raise `lifetimes.pushedRequest` (never above `lifetimes.request`).

### `invalid_request`: `pushed authorization request required`

**When:** `/authorize` without a `request_uri`; the full text is "pushed authorization request required: push the request to the pushed authorization request endpoint first". It is redirected to the client with `state` and `iss`.
**Why:** the server has `pushedAuthorizationRequests: { required: true }` (or a `required` function that answered `true` for this client), or this client has `requirePushedAuthorizationRequests: true` (registered as `require_pushed_authorization_requests`).
**Fix:** the client POSTs the request to `/par` (the metadata's `pushed_authorization_request_endpoint`) and sends the user with `client_id` and `request_uri` only. To lift it, unset `required`, make the `required` function answer `false` for this client, or `store.upsertClient({ ...client, requirePushedAuthorizationRequests: false })`.

### `invalid_request`: `this client requires pushed authorization requests, which this server does not offer`

**When:** `/authorize` for a client whose `requirePushedAuthorizationRequests` is `true`, on a server with no `pushedAuthorizationRequests` option. Redirected, like the entry above.
**Why:** the client can only be served through `/par`, and the endpoint is off.
**Fix:** set `pushedAuthorizationRequests: {}` on `createOAuthServer`, or clear the client's flag.

### `TypeError: createOAuthServer: pushedAuthorizationRequests.required must be a boolean or a function of the client`

**When:** `required` is a string, a number or an object (`'false'`, `1`, `{}`), at `createOAuthServer`.
**Why:** the option takes a flag or a function of the client, and anything else would silently read as a requirement or not.
**Fix:** pass `true`, `false` or `(client) => boolean`.

### `TypeError: createOAuthServer: a required function must answer a boolean, synchronously`

**When:** at request time (`/authorize`), the `required` function returned a promise, `undefined` or a string.
**Why:** only a boolean is a decision; an `async` function or a missing `return` would otherwise read as required or exempt by accident. A function that throws fails the request closed: the error propagates and nothing is consumed.
**Fix:** return a plain boolean, with no `async` and no missing `return`.

### `TypeError: createOAuthServer: lifetimes.pushedRequest must not be longer than lifetimes.request`

**When:** `createOAuthServer()` with `pushedAuthorizationRequests` set and a `lifetimes.pushedRequest` above `lifetimes.request` (10 minutes by default).
**Why:** a pushed request becomes a pending one for `lifetimes.request` once redeemed, and the push is the shorter wait.
**Fix:** `lifetimes: { pushedRequest: '60s', request: '10m' }`: a short push lifetime and a longer consent one.

### `TypeError: createClient: requirePushedAuthorizationRequests must be a boolean`

**When:** `oauth.createClient({ …, requirePushedAuthorizationRequests: 'yes' })` from plain JavaScript or a cast.
**Fix:** pass `true` or `false`, or leave it out. The same field at registration (`require_pushed_authorization_requests`) is `invalid_client_metadata`: "require_pushed_authorization_requests must be a boolean".

## Token exchange

The token exchange grant ([guide](guide/token-exchange.md)); every refusal is an `OAuthError` before anything is minted, status 400 (401 for `invalid_client`). At `/token` an `invalid_grant` reaches the client with the one uniform description; the messages below are what `onError` receives and what a direct `oauth.exchange()` throws.

### `unsupported_grant_type`: `the token exchange grant is not enabled on this server`

**When:** a `/token` request with `grant_type=urn:ietf:params:oauth:grant-type:token-exchange`.
**Why:** `tokenExchange` is not set on `createOAuthServer`.
**Fix:** `createOAuthServer({ …, tokenExchange: { policy: ({ clientId, subject }) => (clientId === 'reports-service' && subject.clientId === 'web-app' ? { mode: 'delegation' } : null) } })`. Always compare `subject.clientId` too, or the service may exchange any client's tokens.

### `unauthorized_client`: `this client is not registered for the token exchange grant`

**When:** the exchange, with a valid client.
**Why:** a client takes the grant only by listing `urn:ietf:params:oauth:grant-type:token-exchange` in its `grantTypes`; it is never implied, not even by an absent list.
**Fix:**

```ts
import { TOKEN_EXCHANGE_GRANT } from '@softistx/janus-oauth';

await store.upsertClient({ ...client, grantTypes: [...(client.grantTypes ?? []), TOKEN_EXCHANGE_GRANT] });
```

### `invalid_client`: `client authentication is required: only a confidential client (client_secret_basic) may do this`

**When:** a public client sends `client_id` in the body to the exchange (a confidential client with no Basic header gets `client authentication is required: this client uses client_secret_basic`).
**Why:** the exchange acts for a user with the service's own authority, so it needs a secret.
**Fix:** a `client_secret_basic` client, sending `Authorization: Basic …` ([client authentication](guide/client-authentication.md)).

### `access_denied`: `the token exchange policy refused this exchange`

**When:** the exchange, everything else valid.
**Why:** `tokenExchange.policy` answered `null`.
**Fix:** decide in the policy from what it is given (`clientId`, `subject.clientId`, `subject.userId`, `subject.scopes`, `actor`, `scopes`, `resource`), and log it there: the client is told no more.

### `TypeError: tokenExchange.policy must answer { mode: 'delegation' | 'impersonation', scopes?, authorizationDetails? } or null`

**When:** the exchange, after the policy ran.
**Why:** the policy returned something else (`undefined` for a path that forgot to return, `true`, a mode that is misspelled, or `scopes` that is not an array, such as a string).
**Fix:** return the object, or `null` to refuse.

### `invalid_request`: `authorization_details is not accepted at token exchange: the new token inherits the subject token's, narrowed by the policy`

**When:** the exchange, with an `authorization_details` parameter (even an empty one).
**Why:** a token exchange never takes details from the request: the new token inherits the subject token's, and the policy narrows them.
**Fix:** drop the parameter. To keep fewer details, answer `authorizationDetails` from `tokenExchange.policy`; to ask for others, run a new authorization.

### `TypeError: tokenExchange.policy answered an authorization detail the exchange does not hold: it can only narrow`

**When:** the exchange, after the policy ran, and it answered `authorizationDetails`.
**Why:** an element of the answer is not one of the context's `authorizationDetails` (compared canonically): a made-up detail, a re-encoded one, or one answered while the exchange re-targets another resource, where none is inherited.
**Fix:** answer a subset of `context.authorizationDetails`: `authorizationDetails: context.authorizationDetails.filter(...)`.

### `TypeError: tokenExchange.policy answered authorizationDetails that is not a list of objects`

**When:** the exchange, after the policy ran.
**Why:** the answer's `authorizationDetails` is a string, a single object, or a list holding something that is not an object.
**Fix:** answer an array of the context's detail objects, or leave the field out to keep them.

### `TypeError: createOAuthServer: tokenExchange.policy must be a function`

**When:** `createOAuthServer()`.
**Why:** `tokenExchange` is set without a `policy`: an exchange with no decision is not offered.
**Fix:** `tokenExchange: { policy }`.

### `TypeError: createClient: the token exchange grant needs a confidential client (tokenEndpointAuthMethod: client_secret_basic)` / `createClient: grantTypes lists the token exchange grant, which needs the server to offer it (the tokenExchange option of createOAuthServer)`

**When:** `oauth.createClient({ grantTypes: [TOKEN_EXCHANGE_GRANT] })`.
**Why:** the client is public, or the server has no `tokenExchange`.
**Fix:** `tokenEndpointAuthMethod: 'client_secret_basic'`, and set `tokenExchange` on the server.

### `invalid_client_metadata`: `grant_types: the token exchange grant is not offered to dynamically registered clients`

**When:** `POST /register` (or `oauth.registerClient()`) with the exchange URN in `grant_types`; a client metadata document with it is refused too (`ClientMetadataError`, `reason: 'invalid_document'`: `grant_types: the token exchange grant is not offered to clients known by a metadata document`).
**Why:** an anonymous client must not be able to exchange users' tokens, and there is no option that offers it.
**Fix:** `oauth.createClient({ name, redirectUris: [], tokenEndpointAuthMethod: 'client_secret_basic', grantTypes: [TOKEN_EXCHANGE_GRANT] })`.

### `invalid_request`: `subject_token is required` / `subject_token_type is given without subject_token` / `subject_token is given without subject_token_type` / `subject_token_type must be urn:ietf:params:oauth:token-type:access_token`

**When:** the exchange. The same four exist for `actor_token` and `actor_token_type`.
**Why:** each token travels with its type, and only `urn:ietf:params:oauth:token-type:access_token` is accepted: this server's access tokens, not an ID token, a refresh token or a token of another issuer.
**Fix:** send `subject_token` and `subject_token_type=urn:ietf:params:oauth:token-type:access_token` together, and the actor's pair only when there is an actor.

### `invalid_request`: `requested_token_type must be urn:ietf:params:oauth:token-type:access_token`

**When:** the exchange with another `requested_token_type` (`id_token`, `jwt`, `refresh_token`).
**Why:** the only type issued is an access token.
**Fix:** omit the parameter, or send the access-token URN.

### `invalid_grant`: `the subject token is unknown, expired or revoked` / `the actor token is unknown, expired or revoked`

**When:** the exchange.
**Why:** no live access token of this server matches. It lapsed, its grant was revoked, or it is a refresh token, a token of another issuer or a typo. Only the hash is looked up.
**Fix:** the service asks the user's client for a fresh token, or the user signs in again.

### `invalid_grant`: `the subject token is already delegated: it cannot be exchanged again` / `the actor token is already delegated: it cannot act again`

**When:** the exchange, with the product of an earlier exchange as subject or actor.
**Why:** no chains: a delegated token carries an `act`, and the policy was never asked to reason about a chain.
**Fix:** exchange the user's original token again, not the exchanged one.

### `invalid_grant`: `the subject token was itself exchanged: it cannot be exchanged again` / `the actor token was itself exchanged: it cannot act`

**When:** the exchange, with the product of an earlier exchange as subject or actor, **impersonation included** (an impersonation token has no `act`, but it is issued to the exchanging client under the subject's grant, and that is what is refused).
**Why:** no chains: the server never builds one. A client exchanging a token from its own grant gets a token like any other, which can be exchanged again; scopes still only narrow and the lifetime stays capped.
**Fix:** exchange the user's original token again, not the exchanged one; as an actor, send a token the exchanging client holds under a grant of its own.

### `invalid_grant`: `the exchanging client was deleted or lost the token exchange grant`

**When:** the exchange, valid, while the client is deleted or its `grantTypes` lose the grant. (`revokeForClient` closes the tokens the client holds at that moment; it does not touch one being minted. `oauth.deleteClient` deletes the record first, so an exchange in flight finds the client gone and revokes what it stored.)
**Why:** the client lost the grant between the first check and the storing of the token; the token just stored is revoked and refused, never handed out.
**Fix:** none for a revoked client; for a retry, restore the client's `grantTypes`.

### `invalid_grant`: `the actor token was not issued to the exchanging client`

**When:** the exchange with an `actor_token`.
**Why:** the actor must be the exchanging client's own token; another client's token cannot be put forward by this one.
**Fix:** send a token the same client holds, or omit `actor_token` for the client to act for itself.

### `invalid_grant`: `the subject token is bound to a DPoP key: send a proof of that key` (and `the actor token …`)

**When:** the exchange of a DPoP-bound token with no `DPoP` header.
**Why:** a bound token is exchanged only with a proof of its key.
**Fix:** send a proof ([the client's side](guide/dpop.md#a-clients-side-with-jose)).

### `invalid_dpop_proof`: `the proof is not from the key the subject token is bound to` (and `the actor token …`)

**When:** the exchange with a proof of another key, or of a key that holds one token but not the other.
**Why:** one proof per request: **both** the subject token and the actor token must be bound to the proof's key (or be unbound), so two tokens bound to different keys can never be exchanged together.
**Fix:** sign the proof with the key the tokens are bound to; if the two are bound to different keys, get one of them again under the other's key.

### `invalid_grant`: `the subject token has lapsed`

**When:** the exchange, a moment after the subject token was valid.
**Why:** it lapsed between the lookup and the mint; the new token never outlives it.
**Fix:** get a fresh subject token and retry.

### `invalid_scope`: `scope asks for more than the subject token holds`

**When:** the exchange with a `scope` the subject token does not hold now.
**Why:** an exchange only narrows, and the ceiling is the scopes the subject token's grant still allows (a scope withdrawn since is not held).
**Fix:** ask for a subset of `subject.scopes`, or omit `scope` to take them all.

### `invalid_scope`: `no scope is left: the target resource offers none of what the subject token holds and the request asks for` / `the policy left no scope and no authorization detail`

**When:** the exchange, after the scopes were cut.
**Why:** the intersection of the subject token's scopes, the request's `scope`, the target resource's scopes and (for the second message) the policy's `scopes` is empty, and no authorization detail is left to carry the token (details are inherited only on the subject's own resource, and the policy may drop them).
**Fix:** target a resource that offers one of them, or answer scopes the request can reach from the policy.

### `invalid_target`: `resource is not one this server issues tokens for` / `resource and audience name different targets`

**When:** the exchange with a `resource` or `audience` that is not a key of `resources`, or two that differ.
**Why:** the target is one configured resource; `audience` is accepted only as the URL of one.
**Fix:** send `resource` equal to a key of `resources` and drop `audience` (or send the same value); omit both to keep the subject token's resource.

## Client credentials

The grant's guide is [Client credentials](guide/client-credentials.md).

### `unsupported_grant_type`: `the client_credentials grant is not enabled on this server`

**When:** a `/token` request with `grant_type=client_credentials`.
**Why:** `clientCredentials` is not set on `createOAuthServer`, so the grant is off and the metadata does not list it.
**Fix:** `createOAuthServer({ …, clientCredentials: true })`, and list the grant on the client (next entries).

### `invalid_client`: `client authentication failed` on the client credentials grant

**When:** the request has no Basic header, a wrong secret, an unknown client id, or the client is public.
**Why:** the grant is for confidential clients only, and this package authenticates them with `client_secret_basic` alone (`client_secret_post` and `private_key_jwt` are not supported). A public client (`tokenEndpointAuthMethod: 'none'`) is refused even when its record lists the grant.
**Fix:** create the client as confidential and send `Authorization: Basic base64(client_id:client_secret)`:

```ts
import { CLIENT_CREDENTIALS_GRANT } from '@softistx/janus-oauth';

const { client, clientSecret } = await oauth.createClient({
	name: 'Nightly sync',
	redirectUris: [],
	tokenEndpointAuthMethod: 'client_secret_basic',
	grantTypes: [CLIENT_CREDENTIALS_GRANT],
	allowedScopes: ['read'],
});
```

### `unauthorized_client`: `this client is not registered for the client credentials grant`

**When:** the request, with a valid confidential client.
**Why:** a client takes the grant only by listing `client_credentials` in its `grantTypes`; it is never implied, not even by an absent list.
**Fix:**

```ts
import { CLIENT_CREDENTIALS_GRANT } from '@softistx/janus-oauth';

await store.upsertClient({
	...client,
	grantTypes: [...(client.grantTypes ?? []), CLIENT_CREDENTIALS_GRANT],
	allowedScopes: ['read'],
	defaultScopes: ['read'],
});
```

### `invalid_scope` on the client credentials grant

**When:** the request, with a registered client. The descriptions:

- `scope names no scope`: `scope=` is empty or only spaces.
- `scope names a scope the resource does not offer`: a scope is not in `resources[url].scopes` of the resource the token is for.
- `no scope is left: this client may not ask for them`: none of the asked scopes is in the client's `allowedScopes` (a client with no `allowedScopes` can ask for none).
- `scope is required: this client has no default scope the resource offers`: the request sent no `scope`, and the client has no `defaultScopes` the resource offers.

**Why:** the token holds the asked scopes (or the client's `defaultScopes`) that the client may ask for and the resource offers; the rest are dropped, and an empty result is refused.
**Fix:** ask for scopes the client may have, or widen the client:

```ts
await store.upsertClient({ ...client, allowedScopes: ['read', 'write'], defaultScopes: ['read'] });
```

### `invalid_target` on the client credentials grant

**When:** the request names a `resource` the server does not serve, or names none and the server has no `defaultResource`.
**Why:** the token's audience is `resource` (RFC 8707) or `defaultResource`.
**Why (opt-in):** a resource serves the grant only with `resources[url].clientCredentials: true`; `defaultResource` must opt in too. Every other resource answers `invalid_target`, so a token issued for a user-facing API is never reachable by a machine client.
**Fix:** see [`resource is not one this server issues tokens for`](#invalid_target-resource-is-not-one-this-server-issues-tokens-for) and [`resource is required (RFC 8707)`](#invalid_target-resource-is-required-rfc-8707): send a `resource` that is a key of `resources`, or set `defaultResource`.

### `invalid_request`: `authorization_details is not accepted by the client_credentials grant`

**When:** the request carries `authorization_details`.
**Why:** a client-only token holds no authorization details.
**Fix:** drop the parameter; use scopes.

### `invalid_dpop_proof` on the client credentials grant

**When:** a client created with `dpopBoundAccessTokens: true` (or a server with `dpop: { required: true }`) asks for a token without a DPoP proof.
**Why:** the token must be bound to a proof key.
**Fix:** send the proof as the trailing argument of `oauth.exchange` (the `DPoP` header at `/token`). The messages and the other proof refusals are under [DPoP](#dpop).

### `invalid_grant`: `the subject token belongs to a client, not a user: it cannot be exchanged`

**When:** a token exchange whose `subject_token` came from the `client_credentials` grant.
**Why:** an exchange acts for a user; a client-only token has none.
**Fix:** exchange a user's token. A service that needs a narrower token of its own asks for it at the client credentials grant, with fewer scopes.

### `TypeError`: client credentials wiring

**When:** `createOAuthServer()` or `oauth.createClient()`.
**Why / Fix:** the messages, each with its fix:

- `createOAuthServer: clientCredentials must be a boolean`: pass `true` or `false`.
- `createOAuthServer: clientCredentials needs a resource that opts in (resources[url].clientCredentials: true)…`: set `clientCredentials: true` on at least one resource (and on `defaultResource`'s entry if you rely on it).
- `createClient: grantTypes lists the client_credentials grant, which needs the server to offer it (the clientCredentials option of createOAuthServer)`: set `clientCredentials: true` on the server that creates the client.
- `createClient: the client_credentials grant needs a confidential client (tokenEndpointAuthMethod: client_secret_basic)`: set `tokenEndpointAuthMethod: 'client_secret_basic'`.
- `createClient: allowedScopes and defaultScopes are for the client_credentials grant: list it in grantTypes`: add `CLIENT_CREDENTIALS_GRANT` to `grantTypes`, or drop the two lists.
- `createClient: allowedScopes must be a list of scopes (non-empty strings with no space)` (the same for `defaultScopes`): one string per scope.
- `createClient: defaultScopes must be within allowedScopes`: every default is also allowed.

### `invalid_client_metadata`: `grant_types: the client_credentials grant is not offered to dynamically registered clients`

**When:** `POST /register` with `client_credentials` in `grant_types`; a client metadata document is refused with `grant_types: the client_credentials grant is not offered to clients known by a metadata document` (the `grant_types` member).
**Why:** a machine client holds a secret and a scope ceiling that only you decide; registration over HTTP never grants it.
**Fix:** create the client with `oauth.createClient()` from your own code.

### Upgrading to the client_credentials grant

**When:** you bump `@softistx/janus-oauth` to the version that adds the grant.
**Why:** the release is a minor on 0.x and carries type changes:

- `OAuthServer.clientCredentials` is a new required member: a hand-built `OAuthServer` double must add it.
- `OAuthClientGrantType` gains `'client_credentials'` and `OAuthEventType` gains `'oauth.token.issued'`: an exhaustive `switch` over either needs the new case.
- `OAuthPrincipal` is now a union on `subjectType` (`OAuthUserPrincipal | OAuthClientPrincipal`). `authenticate` and `authenticateRequest` still return user principals unless you pass `{ clientCredentials: true }`; a client-only token is `invalid_token` otherwise.
- `bearerCaller` returns a `ClientCredentialsCaller` (`kind: 'client'`, `userId: null`) only with `clientCredentials: true`; otherwise a client-only token is a 401 `invalid_token`.
- The store conformance suite has two new cases: `clients.credentialScopesRoundTrip` (round-trip `allowedScopes` and `defaultScopes`) and `grants.reopenRevoked` (`upsertGrant` clears `revokedAt`).
- Nothing changes for a server that leaves `clientCredentials` unset.

**Fix:**

```ts
const oauth = createOAuthServer({
	// …
	clientCredentials: true,
	resources: { [api]: { scopes, clientCredentials: true } },
});
const caller = await bearerCaller({ oauth, clientCredentials: true })(request);
```

Revoking a client-only grant (`revokeForClient`) does not cut the client off: it asks for a new token at once. Delete the client, drop `client_credentials` from its `grantTypes`, or rotate its secret.

### Upgrading to RP-Initiated Logout

**When:** you bump `@softistx/janus-oauth` (and `@softistx/janus-oauth-mongo`) to the version that adds `postLogoutRedirectUris` and `oauth.client()`.
**Why:** the release is a minor on 0.x and carries type and store changes:

- `OAuthServer.client()` is a new required member (through `OAuthClientLookup`): a hand-built `OAuthServer` double must add it.
- The store conformance suite has a new case, `clients.postLogoutRedirectUrisRoundTrip` (the field survives `createClient` and a read).
- `OAuthClientInfo.postLogoutRedirectUris` is optional (absent means none), so a hand-built `OAuthClientInfo` still compiles.
- The Mongo `oauthClients` validator now allows the field: run `syncMongoOAuth(db)` before deploying, or a write is refused with code 121.
- Nothing changes for a client that registers no `postLogoutRedirectUris`: a logout that sends no `post_logout_redirect_uri` still ends the session and lands on `defaultRedirect`, and one that sends a URI is a 400 `invalid_request` (nothing is ended), since no URI is registered.

**Fix:**

```ts
const oauth: OAuthServer = {
	// …
	client: async () => null, // or delegate to your store
};
```

## DPoP

Sender-constrained tokens ([guide](guide/dpop.md)). A refused proof is an `OAuthError` `invalid_dpop_proof` (status 400 at `/token` and `/par`; a 401 `DPoP error="invalid_dpop_proof", error_description="…"` challenge at a resource, with the same description); `use_dpop_nonce` is the same with a `DPoP-Nonce` header. Wiring mistakes are `TypeError`s.

### `invalid_dpop_proof`: `this server requires DPoP-bound access tokens: send a DPoP proof` / `this client requires DPoP-bound access tokens: send a DPoP proof`

**When:** a token request (any grant) with no `DPoP` header.
**Why:** `dpop: { required: true }` on the server (or a `required` function that answered `true` for this client), or `dpopBoundAccessTokens: true` on the client. Nothing was consumed: the code is not spent and the refresh token is not rotated.
**Fix:** the client sends a proof ([the client's side](guide/dpop.md#a-clients-side-with-jose)). To lift it, unset `required`, make the `required` function answer `false` for this client, or `store.upsertClient({ ...client, dpopBoundAccessTokens: false })`.

### `invalid_dpop_proof`: `the request has more than one DPoP proof`

**When:** the `DPoP` header appears twice, or a proof contains a comma.
**Why:** several headers arrive comma-joined and the server does not choose between them (RFC 9449 §4.3).
**Fix:** send one `DPoP` header holding one compact JWT.

### `invalid_dpop_proof`: `the proof is not a JWT` / `typ must be dpop+jwt` / `the proof header has no jwk` / `the proof jwk holds a private key`

**When:** the proof's shape is wrong.
**Why:** a proof is `header.payload.signature` with the protected header `{ typ: 'dpop+jwt', alg, jwk }`, and `jwk` is the **public** key only (no `d`, `p`, `q`, `dp`, `dq`, `qi`, `k` or `oth`).
**Fix:** `new SignJWT(claims).setProtectedHeader({ typ: 'dpop+jwt', alg: 'ES256', jwk: publicJwk })`, with `publicJwk` from `exportJWK(publicKey)`.

### `invalid_dpop_proof`: `the proof is too long` / `the proof jti is too long`

**When:** a proof over 4096 characters, or a `jti` over 256.
**Why:** the server refuses oversized input before decoding it.
**Fix:** a short unique `jti` (`crypto.randomUUID()`), and no extra claims.

### `invalid_dpop_proof`: `the proof algorithm is not allowed`

**When:** the proof's `alg` is not in `dpop.algorithms` (default `['ES256', 'EdDSA']`).
**Why:** the allow-list is the server's; `PS256` and `ES384` are off by default.
**Fix:** sign with an allowed algorithm, or `dpop: { algorithms: ['ES256', 'ES384'], … }`. The metadata's `dpop_signing_alg_values_supported` lists what is accepted.

### `invalid_dpop_proof`: `the proof is not valid or its signature does not verify`

**When:** the signature does not match the `jwk` in the header, the key does not fit `alg`, or the `alg` is `PS256` with an RSA key under 2048 bits.
**Why:** the proof was altered or signed with another key, or the key is unusable for that algorithm.
**Fix:** sign with the private half of the `jwk` you send; for `PS256` use at least a 2048-bit key.

### `invalid_dpop_proof`: `htm does not match` / `htu does not match`

**When:** the proof names another HTTP method or URL than the request.
**Why:** `htm` must be `POST` at `/token` and `/par`, and `htu` the endpoint's public URL (issuer plus path), query and fragment ignored. Behind a proxy, a server whose `issuer` is the internal origin expects an internal `htu`; at a resource, `authenticateRequest` compares with the URL it is given.
**Fix:** put the public origin in `issuer`; at a resource pass `{ headers, method, url }` with the public `url`.

### `invalid_dpop_proof`: `the proof has no jti` / `the proof has no iat`

**When:** a claim is missing.
**Fix:** `jti: crypto.randomUUID()` and `.setIssuedAt()`.

### `invalid_dpop_proof`: `the proof is too old` / `the proof is from the future`

**When:** `iat` is more than `proofLifetime` (60 s by default) plus 5 s in the past, or more than 5 s ahead.
**Why:** a stale proof is a captured one, or the client's clock drifted.
**Fix:** sign a new proof per request, and keep the clients' clocks in sync. Raise `dpop.proofLifetime` only for a slow link.

### `invalid_dpop_proof`: `ath does not match the access token` / `ath is only for a request with an access token`

**When:** the first at a resource: `ath` is not `base64url(sha256(access token))`. The second at `/token` or `/par`: the proof carries an `ath`.
**Why:** a resource proof names its token; a token-endpoint proof names none, and the server refuses an `ath` there on purpose (stricter than RFC 9449).
**Fix:** `ath` for resource calls only, computed from the exact token sent.

### `invalid_dpop_proof`: `the proof was already used`

**When:** a `jti` the replay cache holds, within the proof's life.
**Why:** a proof is single-use: a client that retries must sign a new one (new `jti`), including after a network error whose first try the server received.
**Fix:** a proof per request. If several instances answer, they need one shared cache (`createMongoDPoPReplayCache`): the memory cache is per process.

### `invalid_dpop_proof`: `the proof is not from the key the authorization request announced`

**When:** the code exchange, for a code issued after a `dpop_jkt` at `/authorize` or `/par`, with a proof of another key or none. The code is spent.
**Why:** a `dpop_jkt` binds the code to one key.
**Fix:** prove with the key whose thumbprint was announced, or start again without `dpop_jkt`.

### `invalid_dpop_proof`: `dpop_jkt does not match the key of the DPoP proof`

**When:** `/par` with a `DPoP` proof and a `dpop_jkt` of another key.
**Fix:** drop the `dpop_jkt`, or send the thumbprint of the proof's key.

### `invalid_dpop_proof`: `the proof is not from the key the refresh token is bound to`

**When:** a refresh by a public client whose refresh token is bound, with a proof of another key.
**Why:** a public client's refresh token stays with the key of its code exchange, and each successor inherits it.
**Fix:** refresh with that key. A lost key means signing in again. (A confidential client's refresh token is unbound; the key may change.)

### `invalid_grant` on a refresh with no proof

**When:** a refresh with no `DPoP` header for a bound refresh token. The HTTP answer is the uniform "the authorization grant is invalid, expired or revoked"; `onError` sees "the refresh token is bound to a DPoP key". Nothing rotates.
**Fix:** send a proof of the key the token is bound to.

### `invalid_request`: `dpop_jkt must be the base64url SHA-256 thumbprint of a JWK (43 characters)`

**When:** `/authorize` or `/par` with a malformed `dpop_jkt`.
**Fix:** `jkt = await jwkThumbprint(publicJwk)` (exported by this package), sent as is.

### `use_dpop_nonce`: `the proof needs the current nonce`

**When:** `/token`, `/par` or a resource, with `dpop.nonce` on, and a proof with no `nonce` claim or a stale one. The answer is 400 (a 401 `DPoP error="use_dpop_nonce"` at a resource) with a `DPoP-Nonce` header.
**Why:** by design: the first call teaches the client the nonce (it is sent on errors only).
**Fix:** read `DPoP-Nonce`, sign a **new** proof with `nonce` set (and a new `jti`), retry once ([example](guide/dpop.md#the-use_dpop_nonce-retry)). A client that cannot read the header (a browser without `Access-Control-Expose-Headers: DPoP-Nonce` on a cross-origin call) never sees it.

### 401 `DPoP error="invalid_token"` at a resource

**When:** `authenticateRequest` (so `bearerCaller` and userinfo) refused with the `DPoP` scheme. The `bearerCaller` message is "The token is not good for this request: it is unknown, expired, revoked or for another resource, or it is bound to a DPoP key and was not sent as `Authorization: DPoP` with that key's proof (or is not bound and requires none)."
**Why:** besides a bad token: a bound token sent as `Authorization: Bearer`, an unbound one sent as `DPoP`, a proof of another key than the token's, or a resource server whose `oauth` has no `dpop`.
**Fix:** `Authorization: DPoP <token>` with a `DPoP` proof signed by the key the token is bound to; an unbound token goes as `Bearer`.

### 401 `DPoP error="invalid_dpop_proof"` at a resource

**When:** a bound token whose proof is missing, malformed, replayed, or not for this request.
**Why:** the challenge's `error_description` names the failed check, the same text as at the token endpoint (`htm does not match`, `ath does not match the access token`, `the proof is too old`, `the proof was already used`, …; see the entries above), or one of `the request has no DPoP proof`, `the request has more than one DPoP proof`, `the request has no method or URL to check the proof against`. It is also `description` on `authenticateRequest`'s refusal. The bearerCaller's JSON message stays "The DPoP proof is missing, invalid or not for this request and token."
**Fix:** read the description and fix that check: `htm`, `htu` (the public URL), `ath` of this token, a fresh `iat` and a new `jti`. The description never echoes the proof, so to see the claims decode your own proof, or reproduce with `verifyDPoPProof()`.

### `TypeError: createOAuthServer: dpop needs dpop.replay (createMemoryDPoPReplayCache() for a single instance, or the Mongo cache of janus-oauth-mongo) unless dpop.nonce is set`

**When:** `createOAuthServer({ dpop: {} })`.
**Why:** without a nonce, only a replay cache stops a captured proof from being used again.
**Fix:** `dpop: { replay: createMemoryDPoPReplayCache() }` (one instance), `createMongoDPoPReplayCache(db)`, or `dpop: { nonce: { secret } }`.

### `TypeError: createOAuthServer: dpop.required must be a boolean or a function of the client`

**When:** `required` is a string, a number or an object (`'false'`, `1`, `{}`), at `createOAuthServer`.
**Why:** the option takes a flag or a function of the client, and anything else would silently read as a requirement or not.
**Fix:** pass `true`, `false` or `(client) => boolean`.

### `TypeError: createOAuthServer: a required function must answer a boolean, synchronously`

**When:** at request time, on the code, refresh, device, client credentials or token exchange grant (`a token request`), the `required` function returned a promise, `undefined` or a string.
**Why:** only a boolean is a decision; an `async` function or a missing `return` would otherwise read as required or exempt by accident. A function that throws fails the request closed: the error propagates and nothing is consumed.
**Fix:** return a plain boolean, with no `async` and no missing `return`.

### `TypeError: createOAuthServer: dpop.algorithms must not be empty` / `… has an unknown algorithm "<alg>"` / `dpop.nonce.secret must not be empty`

**When:** `createOAuthServer()` with `dpop.algorithms: []`, an algorithm outside `'ES256' | 'ES384' | 'EdDSA' | 'PS256'`, or `nonce: { secret: '' }`.
**Fix:** list at least one of the four; `secret` is a non-empty string shared by every instance (`process.env.X ?? ''` hides a missing variable: check it).

### `TypeError: createDPoPNonces: secret must not be empty` / `issuer must not be empty` / `window must be a positive number of milliseconds`

**When:** `createDPoPNonces()` called directly (the server builds its own).
**Fix:** pass a non-empty `secret` and `issuer`, and a positive `window`.

### `TypeError: createClient: dpopBoundAccessTokens must be a boolean` / `createClient: dpopBoundAccessTokens needs the server to offer DPoP (the dpop option of createOAuthServer)`

**When:** `oauth.createClient()` with a non-boolean, or with `true` on a server that has no `dpop`.
**Fix:** `true` or `false`; add `dpop: { … }` to `createOAuthServer`, or drop the flag.

### `TypeError: createOAuthServer: a client requires DPoP-bound access tokens (dpopBoundAccessTokens), but the server has no dpop option`

**When:** a token request of a client whose stored record says `dpopBoundAccessTokens: true`, on a server without `dpop`. It is a wiring error, not the client's.
**Why:** the client was stored (by `store.upsertClient`, or under another configuration) with the flag, and this server cannot honour it; issuing a bearer token would drop the requirement silently.
**Fix:** set `dpop` on the server, or clear the flag on the record.

### `invalid_client_metadata`: `dpop_bound_access_tokens must be a boolean` / `dpop_bound_access_tokens: this server does not offer DPoP`

**When:** `POST /register` (`oauth.registerClient()`).
**Fix:** a boolean; `true` only on a server with the `dpop` option. A client metadata document cannot set it.

### `TypeError: createOAuthServer: the store (<name>) dropped the jkt of a DPoP-bound access token: its insertAccessToken and findAccessToken must keep the record's jkt field` (and `… refresh token: its insertRefreshToken and findRefreshToken …`)

**When:** the first bound token the server stores, with a store that does not persist `jkt`.
**Why:** a store that drops `jkt` would make a bound token pass for a bearer one; the server reads it back and refuses to hand it out.
**Fix:** keep the new optional fields (`jkt`, `dpopJkt`, `dpopBoundAccessTokens`) in the adapter and pass the conformance cases ([store guide](guide/store.md#dpop-fields)). With MongoDB, run `syncMongoOAuth(db)` first.

### `TypeError: protectedResource: dpop.algorithms must not be empty` / `… has an unknown algorithm "<alg>"`

**When:** `protectedResource({ dpop: { algorithms } })`.
**Fix:** a non-empty list of `'ES256' | 'ES384' | 'EdDSA' | 'PS256'`, equal to the authorization server's `dpop.algorithms` (the resource's list is advisory).

## Events

### `TypeError: createOAuthServer: events must be a function that takes an OAuth event, or an array of them`

**When:** `createOAuthServer({ events })` with something else (an object, a string, a list holding a non-function), from plain JavaScript or a cast.
**Fix:** pass a function `(event) => void | Promise<void>`, or an array of them. 

### Process warning `OAUTH_EVENT_FAILED`: `the events listener failed on <type> <id>`

**When:** a listener of `events` threw or rejected.
**Why:** the write had landed, so the request is answered as usual; the event is not retried by this package. The warning names the type and the event `id`, and the error's name, never its message.
**Fix:** fix the listener; to not lose events, have it queue them durably and return. Other listeners of a list still ran.

## Optional peers are installed as required

**When:** after `bun add @softistx/janus-oauth` of version 0.23.5 or older, or from a lock that resolved one, `node_modules` holds `@softistx/janus-graphql` and `graphql`, or a second copy of a library sits beside yours.
**Why:** the package document of versions up to 0.23.5 lacks `peerDependenciesMeta`, so Bun, which installs peers, treats every optional peer as required. The published `package.json` is right; only the package document lacks the field. The first version published on npmjs, and every later one, keeps it. Where you do not use the GraphQL resolvers, their peers still arrive, and a second copy of `graphql` can sit beside yours when the ranges differ.
**Fix:** install with `--omit=peer`, which skips every peer, **the required ones too** (verified with Bun 1.4.4), then add the required peers back as direct dependencies, plus `graphql @softistx/janus-graphql` only for the GraphQL resolvers.

```bash
bun add @softistx/janus typescript
bun install --omit=peer
```
