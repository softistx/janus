# @nxgt/janus-oauth

An OAuth 2.1 authorization server for [`@nxgt/janus`](https://www.npmjs.com/package/@nxgt/janus),
as an add-on package: `@nxgt/janus` itself does not change. Your application
keeps its sign-in and its consent screen; this package keeps what the
protocol needs to remember.

> **Not published yet.** This is the storage layer only — the `OAuthStore`
> port, its in-memory reference and the conformance suite. The authorization
> server that uses it (authorize, token, refresh, revoke, client metadata and
> registration) arrives in later versions; see the [roadmap](docs/roadmap.md).

```ts
import { createMemoryOAuthStore, hashOAuthSecret, mintOAuthSecret } from '@nxgt/janus-oauth';

const store = createMemoryOAuthStore();

// A secret is shown to its owner once; the store only ever sees its hash.
const token = mintOAuthSecret();
await store.insertAccessToken({
	tokenHash: hashOAuthSecret(token),
	grantId, userId, clientId,
	resource: 'https://api.example.com/mcp',
	scopes: ['read'],
	createdAt: now,
	expiresAt: new Date(now.getTime() + 3_600_000),
	revokedAt: null,
});
```

## Install

Once published (it is a workspace package until then):

```sh
bun add @nxgt/janus-oauth @nxgt/janus
bun add -d typescript
```

Both peers are required: `@nxgt/janus` — the exact range is in
`peerDependencies` — and `typescript` (6 or 7). `@nxgt/janus` is a **peer**, so
one copy of it defines `StoreFailure`. It expects `"moduleResolution":
"bundler"` and uses `node:crypto`: Bun or Node.

## Subpaths

| Import | What it holds |
| --- | --- |
| `@nxgt/janus-oauth` | **The store**: the `OAuthStore` port and its record types, `createMemoryOAuthStore()`, `assertOAuthStore()`, `OAUTH_STORE_METHODS` (the required method names), `hashOAuthSecret()` and `mintOAuthSecret()` |
| `@nxgt/janus-oauth/conformance` | **For store adapters**: the suite an `OAuthStore` runs |

## The store

`OAuthStore` holds six kinds of record:

| Record | Holds | Atomic operation |
| --- | --- | --- |
| client | a `client_id`, its name and its redirect URIs | |
| authorization request | a request waiting for the user's decision | `consumeAuthorizationRequest`: handed over once |
| code | an authorization code, by hash | `consumeOAuthCode`: `consumed` once, then `replayed` |
| grant | what one user allowed one client on one resource, with which scopes | `upsertGrant`: one grant per user, client and resource |
| access token | an access token, by hash | |
| refresh token | a refresh token, by hash | `rotateRefreshToken`: `rotated` once, then `reused` |

Rules every store keeps: an absence is `null`, `false`, `0` or `[]` and a
failure throws `StoreFailure`; each method is atomic; **codes and tokens are
stored as `sha256` hex hashes, never as the secret**; expiry and revocation are
the caller's decision, so a read answers a record as it is; time is passed in.
The [store guide](docs/guide/store.md) has the detail.

## Testing a store

```ts
import { describe, it } from 'bun:test';
import { describeOAuthStores } from '@nxgt/janus-oauth/conformance';

describeOAuthStores({
	name: 'my store',
	harness: {
		async open() {
			return { store: await openMyStore(), close: () => closeMyStore() };
		},
	},
	runner: { describe, it },
});
```

The harness opens a fresh, empty store per case. Give it `faults` too, so the
outage cases prove that a failure rejects rather than answering "absent"; with
none, they are reported as skipped. Without a test framework, loop over `allOAuthStoreCases` calling `runOAuthStoreCase(case, harness)`; `oauthStoreCases` and `oauthStoreOutageCases` are the two halves, and `SKIP_REASONS` the skip texts. `referenceOAuthStoreHarness()` is the
example to copy.

## Words

The words of [`@nxgt/janus`'s vocabulary](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/vocabulary.md)
keep their meaning. See [docs](docs/README.md) for the words this package adds.
