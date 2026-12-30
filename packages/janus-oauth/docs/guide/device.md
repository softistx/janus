# Device authorization (RFC 8628)

For a client with no browser or no keyboard (a CLI, a TV, a game console): it asks the server for a pair of codes, shows the short one to the user, and polls the token endpoint while the user approves on another device. This page is the whole flow, the wiring, the user code, the security rules and the rate limits.

The consent step stays headless, as for the [authorization-code flow](authorization.md): your application renders the verification page; the package keeps the requests and answers the endpoints.

## The smallest wiring

```ts
import { createMemoryOAuthStore, createOAuthEndpoints, createOAuthServer } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
	auth, // your janus() instance
	store: createMemoryOAuthStore(), // tests only: use @softistx/janus-oauth-mongo in production
	issuer: 'https://id.example.com',
	resources: { 'https://api.example.com/mcp': { scopes: ['read', 'write'] } },
	deviceAuthorization: { verificationUri: 'https://id.example.com/device' }, // the page you build
});

// A client opts in by listing the device URN in grantTypes: it is never implied.
// A list is taken as written, so add 'refresh_token' for a device that refreshes.
const { client } = await oauth.createClient({
	name: 'Acme CLI',
	redirectUris: [], // a client without authorization_code never redirects a browser
	grantTypes: ['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'],
});

const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
for (const { method, path, handler } of endpoints.routes)
	app.on(method, path, (c) => handler(c.req.raw)); // adds POST /device_authorization
```

`oauth.deviceAuthorization` is `true` now, and the metadata document (RFC 8414) announces `device_authorization_endpoint` and lists the device URN in `grant_types_supported`. With the option unset none of that exists.

## The flow

1. **The device asks for codes.** `POST /device_authorization`, a form body with `client_id` (or a Basic header for a confidential client, as at `/token`), and optionally `scope` and `resource`:

   ```http
   POST /device_authorization
   Content-Type: application/x-www-form-urlencoded

   client_id=acme-cli&scope=read%20write&resource=https%3A%2F%2Fapi.example.com%2Fmcp
   ```

   A client that uses [authorization details](authorization-details.md#the-device-flow) (RFC 9396) adds `authorization_details`, a JSON array of at most 8 KiB, and may then omit `scope`.

   The answer is `no-store` JSON (RFC 8628 §3.2):

   ```json
   {
   	"device_code": "…",
   	"user_code": "BCDF-GHJK",
   	"verification_uri": "https://id.example.com/device",
   	"verification_uri_complete": "https://id.example.com/device?user_code=BCDF-GHJK",
   	"expires_in": 600,
   	"interval": 5
   }
   ```

2. **The user opens the verification page on another device**, types the user code (or follows `verification_uri_complete`, for instance from a QR code), signs in, reads who asks for what, and approves or denies. The page is yours: see [The verification page](#the-verification-page).
3. **The device polls** `POST /token` with `grant_type=urn:ietf:params:oauth:grant-type:device_code`, `device_code` and `client_id`, no faster than `interval` seconds:

   | Answer | Meaning | The device |
   | --- | --- | --- |
   | `authorization_pending` | The user has not decided yet | Keeps polling at the same interval |
   | `slow_down` | It polled before the interval had passed. The stored interval is now 5 s longer, for good (`OAUTH_DEVICE_SLOW_DOWN_MS`) | Adds 5 s to its interval, then keeps polling |
   | `access_denied` | The user denied the request | Stops |
   | `expired_token` | The codes lapsed and were never handed over | Stops, starts again from step 1 |
   | `invalid_grant` | The device code is unknown, belongs to another client or resource, or **was already used** | Stops, starts again |
   | the token response | The user approved: an access token and, when the client's `grantTypes` lists `refresh_token` (or has no list), a refresh token, **once** | Stores them |

   Every refusal is status 400, `no-store`, `{ "error", "error_description" }`.

**A replayed device code revokes what it opened.** After the tokens were handed over, the same `device_code` answers `invalid_grant` (not `expired_token`, even after it lapsed), and the grant it created is revoked, as for a replayed authorization code (RFC 9700 §4.3): the code may have leaked. A double poll by one client (two requests before the first answer is stored) is such a replay and revokes the grant: that is intended. So is a retry after a `StoreFailure` or a throwing `tokenResponse` hook that came after the record was consumed: the client must start again. Once the store has dropped the record (Mongo's TTL, 24 h after `expiresAt`, or the memory store's sweep) a replay is an unknown code: `invalid_grant`, nothing revoked. A revoke (`revokeGrant`, `revokeUserGrants`, `revokeClientGrants`, `revokeGrantsByResource`) spends the approved, unconsumed codes it covers differently: their poll answers `denied` (`access_denied`) and revokes nothing, so a re-approval, which opens a new grant under a new id, keeps its own tokens. An unknown code, or one of another client or resource, is also `invalid_grant` and consumes nothing. The HTTP description of an `invalid_grant` is the uniform one ([endpoints](endpoints.md#token-and-revoke)); `onError` receives the real one.

A device that polls too fast gets `slow_down` and its interval grows by 5 s each time, so a client that ignores the new interval loops on `slow_down` with a longer wait each round ([troubleshooting](../troubleshooting.md#slow_down-polled-too-fast-wait-n-seconds-between-polls)).

## Registration

`createClient` and dynamic registration accept an empty `redirectUris` for a client whose `grantTypes` lacks `authorization_code` (a device-only client never redirects a browser); with `authorization_code`, or no `grantTypes`, one URI is still required. In dynamic registration the redirect requirement is skipped only when `grant_types` holds the device URN and `dynamicClients` allows it (the restricted policy admits such a device client with no redirect); a list with neither `authorization_code` nor an offered device URN (`['refresh_token']`, `[]`) is refused whatever the redirect URIs: `invalid_client_metadata` in dynamic registration, a `TypeError` in `createClient`.

Dynamic registration (`/register`) **refuses the device URN** (`invalid_client_metadata`, "grant_types: the device authorization grant is not offered to dynamically registered clients") unless `deviceAuthorization.dynamicClients` is `true` (default `false`), under the `'open'` and the restricted policy alike; the answer never lists a grant it did not record.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `deviceAuthorization` | `OAuthDeviceOptions`: `{ verificationUri: string; dynamicClients?: boolean }` | unset: grant off | Turns the grant on. `verificationUri` is an absolute URL without a fragment: the page where the user types the code. A bad value is a `TypeError` at wiring |
| `deviceAuthorization.dynamicClients` | boolean | `false` | Lets dynamic registration (`/register`) offer the device URN, with no redirect URI needed ([Registration](#registration)) |
| `lifetimes.deviceCode` | duration | `'10m'` | How long a device code and its user code live (`expires_in`) |
| `lifetimes.devicePollInterval` | duration | `'5s'` | The interval a new request starts with (`interval`, rounded up to whole seconds) |
| `endpoints.deviceAuthorization` | path or absolute `https:` URL | `<issuer>/device_authorization` | Where `createOAuthEndpoints` serves it (see [endpoints](endpoints.md)); `endpoints.urls.deviceAuthorization` holds the absolute URL, `undefined` when the grant is off |

```ts
const oauth = createOAuthServer({
	// …
	deviceAuthorization: {
		verificationUri: 'https://id.example.com/device',
		dynamicClients: false, // the default; true lets /register offer the grant
	},
	lifetimes: { deviceCode: '15m', devicePollInterval: '10s' },
});
```

### The server functions

The endpoints call these; use them directly from your own routes or tests. Each throws an `OAuthError` (`unsupported_grant_type`, "the device authorization grant is not enabled on this server") when `deviceAuthorization` is unset. The option's type is `OAuthDeviceOptions` (`{ verificationUri, dynamicClients? }`).

```ts
authorizeDevice(params, credentials?): Promise<OAuthDeviceAuthorization>;
deviceRequest(userCode: string): Promise<OAuthDeviceRequestView | null>;
approveDevice(who: OAuthApprover, userCode: string, options?: ApproveOptions): Promise<{ grantId: string; receipt: OAuthApprovalReceipt }>;
denyDevice(userCode: string): Promise<void>;
exchangeDeviceCode(params, credentials?): Promise<OAuthTokenResponse>;

interface OAuthDeviceRequestView {
	client: { id: string; name: string };
	resource: string;
	scopes: readonly string[]; // what the device asked for
	authorizationDetails: readonly OAuthAuthorizationDetail[];
	createdAt: Date; // when the device asked
	expiresAt: Date;
}
```

| Function | Does | Throws |
| --- | --- | --- |
| `authorizeDevice` | Authenticates the client, checks `scope` and `resource` as `/authorize` does, stores a pending request and answers the codes | `invalid_client`; `unauthorized_client` when the client does not list the device URN; `invalid_scope`, `invalid_target`; `temporarily_unavailable` ("no free user code could be drawn: try again") after five collisions |
| `deviceRequest` | The pending request the code names, typed any way (see [The user code](#the-user-code)), or `null` when unknown, decided or lapsed | |
| `approveDevice` | Allows all the requested scopes or a subset (`options.scopes`), decides the request, then opens the grant (a narrower or differently bound consent revokes the earlier tokens first, as `approve` does) | `invalid_request` "the user code is unknown, already decided, or lapsed"; `invalid_scope` "a scope was not asked for: a user may allow fewer scopes, never more", or "allow at least one scope, or deny the request" for an empty `options.scopes` (the request stays pending, the user code is not looked up first); with `freshWithin` set, a bare user is a `TypeError` and a stale session throws `StepUpRequiredError` |
| `denyDevice` | Denies it: the next poll is `access_denied`. **It checks no approver**: see [Security](#security) | `invalid_request`, as above |
| `exchangeDeviceCode` | The `device_code` grant of the token endpoint; `oauth.exchange()` dispatches to it by `grant_type` | The errors of the table above |

A device request must ask for at least one scope (`/device_authorization` without `scope` is `invalid_scope`; send `scopes_supported`). `approveDevice` takes the same `ApproveOptions` as `approve` (`scopes`, `bound`, `authTime`, `amr`, `acr`); `authTime` defaults to the session's, and `null` records [none](openid-hooks.md#an-unknown-authentication-time). Its `receipt` [undoes the approval](refresh-and-grants.md#undoing-an-approval), and stays on the server. A request the user decides twice, or two users at once, is decided once: the second call throws `invalid_request`.

> The decision is written first, and the grant only on a win: when a deny, a lapse or another approval wins the race, `approveDevice` throws `invalid_request` and writes no grant and no token. The decision comes first; on a win, a consent that narrows the standing grant revokes it with `revokeGrant(id, now, { spare })`, sparing this approval's own code, and then stores the new consent as a new grant. With a store that has the [undo capability](store.md#undoing-an-approval-optional-capability), the standing grant is written or closed only as it was read before the decision: if it changed, `approveDevice` throws `invalid_request`. The loser writes nothing, and the standing grant and its tokens stay. When the stored grant has another id than the one decided on (another consent for the client raced this one), `approveDevice` throws `invalid_request`: ask the device for a new code. Nothing is issued to the device. There is a window between the decision and that revoke: a poll that lands in it mints tokens, and the revoke then revokes them (fail-closed): the device ends with tokens that no longer work.

## The user code

Eight letters drawn uniformly from `BCDFGHJKLMNPQRSTVWXZ` (consonants only: no vowel makes a word, no `I`, `O`, `U` or `Y` is taken for a digit), shown as `BCDF-GHJK`. What the user types is normalised before it is hashed: upper-cased, without dashes or spaces, so `bcdf ghjk`, `BCDF-GHJK` and `bcdfghjk` name the same request. That is 20^8, about 2.5 x 10^10 codes: enough against a person at a keyboard, **not** against a script, which is why [the guesses must be throttled](#security).

`verification_uri_complete` is `verificationUri` with `?user_code=BCDF-GHJK` added: your page reads the query and still shows the request for the user to approve.

## The verification page

Your application renders it; the GraphQL surface of [`@softistx/janus-oauth/graphql`](graphql.md#device-authorization) gives it three fields, all for a signed-in viewer:

```graphql
query Lookup($userCode: String!) {
	oauthDeviceRequest(userCode: $userCode) {
		client { id name host }
		resource
		scopes { name label }
		authorizationDetails
		expiresAt
	}
}
# authorizationDetails is a JSON array string, null when the device asked for none:
# render every one, and send back the ones the user allows.
mutation Allow($userCode: String!, $scopes: [String!], $details: String) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, authorizationDetails: $details)
}
mutation Refuse($userCode: String!) {
	denyOAuthDeviceRequest(userCode: $userCode)
}
```

Without GraphQL, the same three steps are `oauth.deviceRequest(userCode)`, `oauth.approveDevice(who, userCode, { scopes })` and `oauth.denyDevice(userCode)`:

```ts
import { OAuthError } from '@softistx/janus-oauth';

app.post('/device/approve', async (c) => {
	const { userCode, scopes } = await c.req.json<{ userCode: string; scopes: string[] }>();
	const who = await currentSignedInUser(c); // yours: the Authenticated of a fresh sign-in, or null
	if (who === null) return c.json({ error: 'sign in first' }, 401);
	await throttleUserCodes(c); // yours: see Security
	try {
		await oauth.approveDevice(who, userCode, { scopes });
		return c.json({ ok: true });
	} catch (error) {
		if (error instanceof OAuthError) return c.json({ error: 'unknown code' }, 404);
		throw error;
	}
});
```

`deviceRequest()` answers `authorizationDetails` too (RFC 9396, `[]` when none were asked) and `approveDevice` takes `authorizationDetails`, a subset of them: see [authorization details, the device flow](authorization-details.md#the-device-flow). **Render every one**: the approval defaults to all of them, on a device the asking client does not control.

The page must show **who asks and for what**: `client.name` is whatever the client claims, so show `client.id` and its host beside it, and the scopes with their labels ([Security](#security)).

## Security

**Throttle user-code entry.** There are about 2.5 x 10^10 user codes and one lives 10 minutes by default; unthrottled, a script that tries codes against the verification page can land on a live one. Install `beforeUserCodeLookup` in `oauthResolvers()` ([GraphQL](graphql.md#throttling-the-guesses)), or throttle `deviceRequest`, `approveDevice` and `denyDevice` yourself. Count the misses (a `null` from `deviceRequest`, an `OAuthError`), key them by viewer and by address, and require a signed-in user before any lookup. There is a small timing gap between a live and a dead code (the client is read only for a live one), so the throttle is required whatever the answers look like.

**Answer every `approveDevice` refusal the same way.** An app wiring its own transport must answer every `approveDevice` refusal the same way (as the GraphQL `approveOAuthDeviceRequest` resolver does, `NOT_FOUND`), or a refusal tells a live code from a dead one.

**Anyone holding a user code can deny it.** `denyDevice` takes no approver, as RFC 8628 has none: whoever sees the code on the device's screen can refuse it and cost the user a new request. The GraphQL field needs a signed-in viewer but does not compare it with anyone.

**The hashes can be reversed offline.** The store keeps `sha256(device_code)` and `sha256(user_code)`, never the codes, but a user code has about 34 bits of entropy: a database dump lets an attacker recover the live user codes by brute force. A device code is 256 bits and cannot be recovered. Keep the store's backups as private as its tokens, and let codes lapse quickly.

**Phishing (RFC 8628 §5.4).** An attacker starts a flow on their own device and sends the user code, or its `verification_uri_complete`, to a victim. The page must therefore:

- show the client's name **and** its id or host, and the scopes, so the user can recognise the request;
- never approve by itself from `verification_uri_complete`: the code in the link only fills the field;
- require a fresh sign-in to approve: with `freshWithin` set (and always in the GraphQL field, `freshWithin` default `'5m'`) a stale session is `STEP_UP_REQUIRED`.

**A client opts in.** A client whose `grantTypes` does not list `urn:ietf:params:oauth:grant-type:device_code` gets `unauthorized_client` at `/device_authorization` and at `/token` (a client with no `grantTypes` takes `authorization_code` and `refresh_token` only). Dynamic registration and `createClient` accept the URN; a client registered before it is not enabled. The list is taken as written: a device client that refreshes lists `refresh_token` beside the URN, else its refresh is `unauthorized_client` ([refresh guide](refresh-and-grants.md#a-clients-granttypes)). A client whose list is `[DEVICE_GRANT]` alone gets an access token and **no** `refresh_token` in the device token answer (no key, no stored refresh row); with `[DEVICE_GRANT, 'refresh_token']` it gets both.

**A store needs the capability.** `createOAuthServer` throws a `TypeError` when `deviceAuthorization` is set over a store without it, and `assertOAuthStore` refuses a store with only some of the four methods ([The store](store.md#device-authorizations-optional-capability)).

## Rate limits to put in front

| Endpoint | A starting point |
| --- | --- |
| `POST /device_authorization` | 10 per minute per address: each call stores a request for anyone with a registered device client. Public clients authenticate by `client_id` alone |
| `POST /token` polling | The protocol already limits it: a device that polls faster than its interval gets `slow_down`. Cap it per address anyway, 60 per minute, so a loop that ignores `slow_down` costs little |
| The verification page (`oauthDeviceRequest`, approve, deny) | Per viewer and per address, counting misses: 5 misses per 10 minutes per viewer is a starting point. This is the brute-force surface |

Answer a limited request with `429` and `Retry-After`.

## Testing

`createMemoryOAuthStore()` implements the capability. A flow in a spec:

```ts
const asked = await oauth.authorizeDevice({ client_id: client.id, resource: 'https://api.example.com/mcp', scope: 'read' });
await oauth.approveDevice(signedIn, asked.user_code, { scopes: ['read'] });
const tokens = await oauth.exchangeDeviceCode({
	grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
	device_code: asked.device_code,
	client_id: client.id,
});
```

A third-party store runs the `device` group of [`describeOAuthStores`](store.md#writing-an-adapter), which it skips with a reason when the store has no capability.

See also: [Endpoints](endpoints.md), [GraphQL](graphql.md), [The store](store.md), [Troubleshooting](../troubleshooting.md).
