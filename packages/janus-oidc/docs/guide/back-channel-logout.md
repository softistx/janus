# Back-channel logout

[OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html)
lets the provider tell a client, server to server, that a user's session ended.
The provider signs a **logout token** and POSTs it to the client's
`backchannel_logout_uri`; the client then ends its own session. It is off until
you pass the option. Front-channel logout and session management stay out of
scope.

```ts
// claims, oauth, user, session and audit stand for your own code
const oidc = createOidcProvider({
	claims,
	backchannelLogout: {}, // the defaults; every member is optional
});

// when a user signs out, or a session is revoked
const results = await oidc.backchannelLogout(oauth, {
	subject: user.id, // the `sub` of the ID Tokens
	sid: session.id, // the `sid` the ID Tokens carried (optional)
	clientIds: ['app-a', 'app-b'], // the clients that hold a session of this user
});
for (const result of results) {
	if (result.outcome === 'failed') audit('backchannel-failed', result);
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `fetch` | global `fetch` | The transport, `(url, init) => Promise<Response>`. Inject one to test, or one that refuses private addresses. |
| `timeout` | `'5s'` | How long one attempt may take. |
| `retries` | `2` (max `5`) | Attempts after the first when the client's server fails. `0` makes one attempt. |
| `retryDelay` | `'1s'` | The pause before the first retry, doubled for each next one. |
| `tokenLifetime` | `'2m'` | How long a logout token is valid. |

An open-policy server (`dynamic: { redirectUris: 'open' }` style) lets a registrant name any `https:` host: inject a `fetch` that refuses private and loopback addresses. A bad value is a `TypeError` when the provider is made.

The types are exported: `OidcBackchannelLogoutOptions` (the option),
`OidcBackchannelLogoutRequest` (the call's argument), `OidcBackchannelLogoutResult`
(one per client) and `OidcBackchannelLogoutSkip` (the `reason` of a skip).

## Registering the URI

A client registers `backchannel_logout_uri` and, optionally,
`backchannel_logout_session_required` (default `false`): on the record
(`backchannelLogoutUri`, `backchannelLogoutSessionRequired`), with
`createClient`, or in dynamic registration. The URI is `https:` only, absolute,
without a fragment or credentials. With `dynamic: { redirectUris: [...] }`
(restricted mode) it must be on the origin of one of the listed redirect URIs.
A client metadata document (a URL `client_id`) **ignores** both fields: the
provider would otherwise POST to an address any third party chose.

## A `fetch` that refuses private addresses

The URI comes from a client registration, so inject a transport that connects
only to public addresses (`isPublicAddress` is exported by
`@softistx/janus-oauth`):

```ts
import { lookup } from 'node:dns/promises';
import { isPublicAddress } from '@softistx/janus-oauth';

const publicOnly = async (url: string, init: RequestInit) => {
	const { hostname } = new URL(url);
	const addresses = await lookup(hostname, { all: true });
	if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
		throw new Error('the logout URI does not resolve to a public address');
	}
	return fetch(url, init);
};

createOidcProvider({ claims, backchannelLogout: { fetch: publicOnly } });
```

A refusal is a thrown error, so the client's result is `failed` after the
retries (a refusal is retried like a network error). The name is resolved again
when `fetch` connects: for a hard guarantee, connect to the checked address
yourself.

## The logout token

A JWT with `typ: logout+jwt`, signed with the issuer's current signing key and
claims `iss`, `aud` (the client), `iat`, `exp` (2 minutes), `jti`, `events`
(`http://schemas.openid.net/event/backchannel-logout`) and `sub` and/or `sid`.
A client that registered `backchannel_logout_session_required` expects a `sid` that matches its ID Token's, which this package does not issue: such a client is skipped unless you pass one. It never carries a `nonce`. The body is `logout_token=<jwt>`,
`application/x-www-form-urlencoded`, with `Cache-Control: no-store`.

The provider keeps no sessions, so the application says which clients to tell
(`clientIds`) and supplies the `sid`. This package's ID Token hook does not put a `sid` in the ID Tokens it issues, so
the `sid` you pass can only match one your own code gave the client some other
way. Without one, the token carries `sub` alone and ends every session of the
user at the client. A client with
`backchannelLogoutSessionRequired` is skipped (`sidRequired`) when you pass no
`sid`.

## Results

Clients are tried at the same time, with no concurrency cap: pass the clients that really hold a session. The worst case per client is `retries` retries with a doubling pause (about 31 s of waiting at `retries: 5`) plus one timeout per attempt. `tokenLifetime` is not capped; keep it short, as the spec asks. A failed 5xx carries both `status` and an `error` text.

One entry per distinct client id, in order, never a throw for one client:

| `outcome` | `reason` / fields |
| --- | --- |
| `delivered` | a 2xx answer; `attempts`, `status` |
| `failed` | a network error, a timeout, a 5xx, 408 or 429 after the retries, or a final 4xx or redirect; the store's `client()` throwing; or a stored URI that is not `https:` (0 attempts); `attempts`, `status` or `error` |
| `skipped` | `unknownClient`, `noUri` (no `backchannel_logout_uri`) or `sidRequired` |

A 4xx and a 3xx are final (a redirect is never followed). Only a transport
failure, a timeout, a 5xx, a 408 and a 429 are retried.

Calling it without the option, or before a `tokenResponse` hook was made for the
issuer, is a `TypeError`. With no current signing key the promise rejects with `NoSigningKeyError`. A bad request (an empty `subject` or `sid`, `clientIds` not a list of ids) is a `TypeError` (`backchannelLogout: subject must be the non-empty id of the user`, `backchannelLogout: sid must be a non-empty string`, `backchannelLogout: clientIds must be a list of client ids`).

## Discovery

With the option, discovery publishes `backchannel_logout_supported: true` and
`backchannel_logout_session_supported: true`.
