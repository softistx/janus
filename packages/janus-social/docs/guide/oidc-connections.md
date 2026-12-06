# OIDC connections

This page is for an application whose customers bring **their own** OpenID Connect identity provider (a company's Entra ID, Okta or Google Workspace): the connections live in your database, are read when someone signs in, and need no restart to add, edit or drop. Presets and `oidcProvider` are fixed at wiring; `oidcConnections` is the same engine, driven by stored records.

Each stored record is an **OIDC connection**: one tenant's identity provider. It is not a database connection.

## Wiring

You write one thing, a read-only `ConnectionSource` over your own table. Everything else is wiring `resolve` into the core.

```ts
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import {
	type ConnectionSource,
	type OidcConnection,
	oidcConnections,
} from '@softistx/janus-social';
import { z } from 'zod';

declare const table: {
	byId(id: string): Promise<OidcConnection | null>; // yours: your table
	byDomain(domain: string): Promise<OidcConnection | null>;
};

const source: ConnectionSource = {
	findConnection: (id) => table.byId(id), // null: absent. A throw: the table is down
	findConnectionByDomain: (domain) => table.byDomain(domain), // exactly one, or null
};

export const connections = oidcConnections({
	source,
	redirectUri: 'https://app.example.com/auth/sso/callback', // yours: one URL for every connection; prefer one per connection, see "Identity provider mix-up"
});

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(), // tests only: use a database store in production
	hasher: scryptHasher(),
	social: {
		resolveProvider: connections.resolve, // looked up at start and again at complete
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});
```

The visitor's provider name is the record's `id`: `auth.social.start({ provider: 'acme-corp', returnTo: '/' })` signs in through the connection `acme-corp`. With a string `redirectUri`, register the same URL with every identity provider; the flow cookie says which connection the callback belongs to. With customers who run their own identity provider, give each connection its own URL instead: see [identity provider mix-up](#identity-provider-mix-up). The core side of this is in [providers resolved at request time](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md#providers-resolved-at-request-time).

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `source` | `ConnectionSource` | required | Where the records live |
| `redirectUri` | `string \| (connection: OidcConnection) => string` | required | `https`, or `http` on a loopback host. A string is one URL for every connection; a function answers one per connection, and the callback must then be bound with `connections.callback(id, parameters)`, see [identity provider mix-up](#identity-provider-mix-up) |
| `fetch` | `SocialFetch` | a transport pinned to the checked addresses | Called once a request passed the URL guard. It must honour `init.redirect` (the guard sends `'manual'` and refuses any 3xx) and `init.signal` (the guard's timeout). When absent, the request connects only to the addresses the guard checked; a `fetch` given here resolves the host itself and is not pinned ([DNS rebinding](#dns-rebinding-the-connection-goes-to-the-checked-address)) |
| `timeout` | `number` | `10000` | Milliseconds each request may take, body included |
| `allowUrl` | `(url: URL) => boolean` | absent | Narrows the URL policy; never widens it |
| `cache` | `{ max?, idleMs? }` | `{ max: 500, idleMs: 3_600_000 }` | The discovery cache, see [cache](#the-cache) |
| `clock` | `Clock` | system clock | The metadata cache's time and the key-request cooldown; the key set's age follows the system clock |
| `resolveHost` | `(host: string) => Promise<readonly string[]>` | `node:dns/promises` `lookup` | Resolves a host to all its addresses for the URL guard. For specs: a fake resolver replaces the real DNS lookup, and the addresses it answers are still checked by the policy |

A bad option is a `TypeError` naming it, at construction.

The facade answers `{ resolve, forEmail, callback, advertisesIssParameter }`. `resolve(name)` answers `null` for a name that is not a provider name (it never reaches your source) and for a connection your source does not have; the core then answers `SOCIAL_PROVIDER_UNKNOWN`. A failure of your source (a thrown `StoreFailure`, say) propagates untouched. Nothing is kept per connection: the provider is built again on every `resolve`.

## The record

```ts
import type { OidcConnection } from '@softistx/janus-social';

export const acme: OidcConnection = {
	id: 'acme-corp',
	issuer: 'https://login.acme.example/oauth2/default',
	client: { id: 'abc123', secret: process.env['ACME_SECRET']! }, // yours: the client registered for you
	domains: ['acme.example'],
	revision: 1,
};
```

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `id` | `string` | required | The provider name: `/^[a-z][a-z0-9-]{0,31}$/`. Links and events carry it. **Never changed while accounts are linked** |
| `issuer` | `string` | required | The issuer URL, `https`, whose discovery document is read. Written exactly as the provider states it (lowercase scheme and host; no query, fragment, credentials, or empty, `.` or `..` path segment). **Never changed while accounts are linked** |
| `client.id`, `client.secret` | `string` | required | The client you registered. The secret never reaches a message |
| `client.authentication` | `'post' \| 'basic'` | what the server lists | How the secret reaches the token endpoint |
| `client.idTokenSignedResponseAlg` | `ConnectionAlgorithm` | the intersection of `RS256`, `PS256`, `ES256`, `EdDSA` with what the metadata lists (`RS256` when it lists none) | Pins the one algorithm the ID token must use |
| `scopes` | `string[]` | `['openid', 'email', 'profile']` | `openid` is always added |
| `domains` | `string[]` | required | The e-mail domains this connection is the sign-in of, **verified by your application**. Lowercased and converted to punycode; every label is `a-z`, `0-9` or `-` (no `%`, `_` or other character). Ownership is checked on `checkConnection`'s output. May be empty only with `emailTrust: 'claim'` |
| `emailTrust` | `'claimAndDomain' \| 'domain' \| 'claim'` | `'claimAndDomain'` | See [e-mail trust](#e-mail-trust) |
| `claims` | `{ email?, emailVerified?, name?, picture? }` | the standard names | The ID token claims that fill the identity. `accountId` is always `sub`. A protocol claim name (`sub`, `iss`, `aud`, `azp`, `nonce`, `at_hash`, `acr`, `amr`, `auth_time`) is refused |
| `stepUp` | `{ acrValues?, maxAge? }` | absent | Held on every sign-in through this connection, as [`oidcStepUp`](oidc-step-up.md) |
| `requireIssParameter` | `boolean` | `false` | `true` refuses an authorization response without the `iss` parameter (RFC 9207), whatever the metadata advertises. See [identity provider mix-up](#identity-provider-mix-up) |
| `userinfo` | `boolean` | `false` | `true` fills the mapped claims the ID token lacks from the userinfo endpoint. See [userinfo fallback](#userinfo-fallback) |
| `hostedDomain` | `string` | absent | A bare domain (`acme.com`, lowercased by the check) the ID token's `hd` claim must equal. See [hosted domain](#hosted-domain-google-workspace) |
| `pushedAuthorization`, `dpop` | as [PAR and DPoP](par-dpop.md) | as there | Per connection |
| `revision` | `string \| number` | absent | Optional, for your own bookkeeping; `janus-social` does not read it |

An unknown key is refused, so a typo never silently disables a setting. The ID token's clock tolerance is pinned at 30 seconds (`exp`, `nbf`, `iat`); there is no option. The ID token's signature is always verified, with the key set the issuer publishes; `none` and the `HS*` algorithms cannot be written and are refused if a stored record holds them.

## Checking a record before it is stored

`checkConnection` is the gate for your admin write path. It throws one `TypeError` listing every problem by field name, never a value, and answers a normalised copy (defaults written in, domains in punycode) without touching the record you passed.

```ts
import { checkConnection } from '@softistx/janus-social';

declare function save(record: unknown): Promise<void>; // yours

export async function saveConnection(input: unknown): Promise<void> {
	try {
		await save(checkConnection(input)); // store what came back, not what came in
	} catch (error) {
		if (error instanceof TypeError) {
			// error.message: one line per problem, e.g. checkConnection: "domains" holds a value that is not a domain name
		}
		throw error;
	}
}
```

Two checks stay yours, because only your table can make them:

- **A domain belongs to one connection.** `findConnectionByDomain` answers exactly one record; two connections claiming `acme.example` would let one tenant intercept the other's sign-ins. Refuse the write that would duplicate a domain.
- **Prove the domain.** `domains` is what makes the e-mail trusted: only add a domain the customer proved they own (a DNS TXT challenge, say).

`checkConnection` does not read the network: whether the issuer's host is allowed is decided when its discovery document is fetched.

## Home-realm discovery

`forEmail(email)` answers the id of the connection that owns the address's domain, or `null`. Use it to send a visitor to their company's sign-in after they type their e-mail.

```ts
import { connections, auth } from './wiring';

export async function startFor(email: string) {
	const id = await connections.forEmail(email); // 'acme-corp', or null for an unknown domain
	if (id === null) return null; // show the password form instead
	return auth.social.start({ provider: id, returnTo: '/' });
}
```

It answers `null` for an address that is not one, and for a domain with no connection. It reveals whether a domain has single sign-on, so rate-limit the route that calls it.

### Matching the same domains yourself

An app that keeps its own domain rules (an allowlist, an "SSO required" rule per domain) must read domains exactly as `forEmail` does. The package exports its two helpers, so no copy is needed:

```ts
import { domainOfEmail, normalizeDomain } from '@softistx/janus-social';

domainOfEmail('Ada@ACME.example.'); // 'acme.example' (lower case, trailing dot dropped)
domainOfEmail('ada@bücher.example'); // 'xn--bcher-kva.example' (punycode)
domainOfEmail('not an address'); // null
normalizeDomain(' ACME.example '); // 'acme.example'
normalizeDomain('localhost'); // null: a single label is not a mail domain
```

`normalizeDomain(value)` answers the lower-case ASCII domain, or `null` for anything that is not a plain domain name (an address, a URL, a wildcard, a single label, an IP literal, two trailing dots). `domainOfEmail(address)` answers the normalised domain of an address with exactly one `@`, no whitespace and a non-empty local part, or `null`.

## Identity provider mix-up

When customers run their own identity provider, one of them can be hostile. With one redirect URI for every connection, a hostile provider can pass a visitor's sign-in on to **another** connection's provider: that provider signs the visitor in and returns its code to the shared callback, the flow still names the hostile connection, and the code is posted to the hostile provider's token endpoint. Whoever holds the code can then sign in as the visitor. This is the mix-up of [RFC 9207](https://www.rfc-editor.org/rfc/rfc9207#section-1). The `iss` response parameter stops it, but only for providers that send it, and many do not.

There are two defences. Use the first for every new connection, and the second wherever the provider supports it.

### A redirect URI per connection

Give `redirectUri` as a function, and bind the callback to the connection its URL names:

```ts
import { connections, auth } from './wiring';
// wiring: oidcConnections({ source, redirectUri: (connection) => `https://app.example.com/auth/sso/${connection.id}/callback` })

// GET /auth/sso/:id/callback
export async function ssoCallback(request: Request, id: string, flow: string) {
	const received = new URL(request.url).searchParams;
	return auth.social.complete({
		callback: connections.callback(id, received), // `id` from the URL's path, never from the flow
		flow,
		purpose: 'signIn',
	});
}
```

Each identity provider registers only its own URL, so the other provider refuses the hostile redirect, or returns its code to **its own** callback. There, the callback is bound to that connection while the flow names the hostile one, and the sign-in is refused before any request: `PROVIDER_ERROR` with the reason `'refused'`, and no code leaves your server.

- `connections.callback(id, parameters)` answers a copy of the parameters bound to `id`. Pass that copy, as it is, to `social.complete`: the binding is held beside the object, so a copy of the copy (`new URLSearchParams(bound)`) is unbound.
- With a function, a callback that was **not** bound is refused too, so a route that forgets the call fails closed.
- With a string, binding is optional: an unbound callback passes as before, and one bound to another connection is refused.
- The function receives the checked record and must answer an `https` URL (`http` on a loopback host). Anything else is a `TypeError` at `resolve`.
- The callback route is yours to write, as above. The ready-made routes of `@softistx/janus-hono` (`socialRoutes`) call `social.complete` with the parameters they received and cannot bind them yet: with a function, a connection's sign-in through them is refused. The `@softistx/janus-graphql` resolver binds them through its `bindCallback` option: `socialResolvers({ auth, bindCallback: (callback, { ctx }) => connections.callback(idOfYourRoute(ctx), callback) })`. A refusal by the visitor (`error=access_denied`) must be bound too, or it reads `refused` instead of `denied`.

Moving a live connection from the shared URL to its own means your customer registers the new URL first. Until then, keep answering the shared URL for that record:

```ts
import { type OidcConnection, oidcConnections } from '@softistx/janus-social';

declare const source: import('@softistx/janus-social').ConnectionSource; // yours
declare const migrated: ReadonlySet<string>; // yours: the ids whose provider registered the new URL

export const connections = oidcConnections({
	source,
	redirectUri: (connection: OidcConnection) =>
		migrated.has(connection.id)
			? `https://app.example.com/auth/sso/${connection.id}/callback`
			: 'https://app.example.com/auth/sso/callback',
});
```

The shared route then binds with the id the visitor chose **before** leaving (kept in a cookie of your own, set at `social.start`), which is as strong as the shared URL ever was: only the per-connection URL stops the mix-up.

### Requiring the `iss` response parameter

A provider that implements RFC 9207 returns `iss` with the code. `requireIssParameter: true` on the record refuses a response without it, so the code is never posted to a provider that did not issue it, even on a shared redirect URI:

```ts
import { checkConnection, type OidcConnection } from '@softistx/janus-social';
import { connections } from './wiring';

declare const input: Omit<OidcConnection, 'requireIssParameter'>; // yours: the admin form's record
declare function save(record: unknown): Promise<void>; // yours

const advertised = await connections.advertisesIssParameter({ issuer: input.issuer });
await save(checkConnection({ ...input, requireIssParameter: advertised }));
```

`advertisesIssParameter({ issuer })` reads the discovery document through the same guard and cache as a sign-in, and answers whether it sets `authorization_response_iss_parameter_supported`. An issuer that cannot be read is `PROVIDER_ERROR`, never `false`. Without the field, `iss` is still required when the metadata advertises it, and compared with the connection's issuer whenever it is present; the field pins that requirement in your record, so a provider that later drops the line from its metadata cannot lift it. A refusal by the visitor (`error=access_denied`) stays `denied` with or without `iss`.

## Hosted domain (Google Workspace)

A Google Workspace connection can accept only the accounts of one Workspace domain. Set `hostedDomain` to the bare domain:

```ts
checkConnection({
	id: 'acme',
	issuer: 'https://accounts.google.com',
	client: { id: '…', secret: '…' },
	domains: ['acme.com'],
	hostedDomain: 'acme.com',
});
```

1. The authorization request carries `hd=acme.com`. This is only a hint that narrows Google's account chooser; the visitor can remove it from the URL.
2. Once the ID token's signature and claims are verified, its `hd` claim must be a string equal to `hostedDomain` (compared in lowercase ASCII, the punycode form: `checkConnection` stores a Unicode domain as punycode, and a Unicode `hd` is refused). A missing `hd` (a personal Google account has none), another domain or a non-string refuses the sign-in with `PROVIDER_ERROR`, `reason: 'refused'`, cause `{ check: 'hd' }`. The message never carries the claim.
3. `google({ hostedDomain })` for a single Google sign-in uses this same check and hint (and the same normalisation).
4. `hd` is read from the ID token only. The [userinfo fallback](#userinfo-fallback) never fills it, and the check runs before userinfo is asked.

Without the field, nothing is added and `hd` is never read. `checkConnection` refuses a value that is not a domain (`"hostedDomain" must be a domain`). See [troubleshooting](../troubleshooting.md#the-id-token-the-identity-provider-refused-or-answered-something-unusable-with-check-in-the-cause-connections).

## Userinfo fallback

Some identity providers put the e-mail or the names only in the userinfo answer, not in the ID token. Set `userinfo: true` on the record to read them there:

```ts
import { checkConnection } from '@softistx/janus-social';

declare function save(record: unknown): Promise<void>; // yours

await save(
	checkConnection({
		id: 'acme',
		issuer: 'https://login.acme.example',
		client: { id: 'client-id', secret: 'client-secret' },
		domains: ['acme.example'],
		userinfo: true,
	}),
);
```

What happens, in order:

1. The ID token is verified as usual (signature, `iss`, `aud`, `exp`, `nonce`, step-up).
2. The `userinfo_endpoint` of the discovery document is called with the access token, through the same guarded fetch (public addresses only, `https`, size and time caps).
3. The answer's `sub` must equal the ID token's. A different or missing `sub` refuses the sign-in and nothing is merged.
4. Only the claims the record maps (`email`, `emailVerified`, `name`, `picture`, by default `email`, `email_verified`, `name`, `picture`) are read from the answer (plus the standard `given_name`, `family_name` and `locale`, which fill the identity's `givenName`, `familyName` and `locale`), and only where the ID token does not carry that claim. **The ID token wins**: userinfo never replaces a claim, and never adds `sub` or anything unmapped. **The e-mail and its verified flag come as one pair from one source**: when the ID token has no e-mail, both come from userinfo (a lone `email_verified` of the ID token is ignored whenever the address does not come from the ID token: userinfo's flag, or none, applies); when it has the e-mail but no flag, userinfo's flag is taken only if userinfo's e-mail is the same address, otherwise nothing is.
5. The merged claims go through the usual mapping and the [e-mail trust](#e-mail-trust) policy: an address that only userinfo supplied is verified under the same rules.

Without the field (the default), userinfo is never called. Every failure is a `PROVIDER_ERROR`: the issuer lists no `userinfo_endpoint`, the access token is not a bearer token (a [DPoP](par-dpop.md) connection is not supported, and `checkConnection` refuses `userinfo` with `dpop`), the endpoint answers an error or something that is not a JSON object (a signed `application/jwt` answer is not supported), the `sub` differs, or the request times out. See [troubleshooting](../troubleshooting.md#the-userinfo-request-the-identity-provider-refused-or-answered-something-unusable-connections). Ask for the scopes the claims need (`email`, `profile`; the default `scopes` do).

## E-mail trust

The core links a social sign-in to an existing local account **by e-mail, only when the provider vouches for it**. A tenant controls what its identity provider claims, so a verified claim alone proves little: an administrator of any tenant can assert any address. `emailTrust` says what counts.

| Policy | The e-mail is verified when | Use it for |
| --- | --- | --- |
| `'claimAndDomain'` (default) | `email_verified` is true **and** the address is in `domains` | Okta, Google Workspace, most providers |
| `'domain'` | the address is in `domains` | Providers that send no `email_verified`, such as Entra ID |
| `'claim'` | `email_verified` is true | Nothing, unless every tenant is trusted completely. Opt-in and dangerous: a tenant can then take over any account by claiming its address |

An address outside `domains` is still returned as `email`, but never as verified: a hostile tenant's `ceo@victim.example` is not linked to the real account (the core answers `EMAIL_NOT_VERIFIED_FOR_LINK`, or refuses the sign-up as `EMAIL_UNVERIFIED`).

## Per identity provider

### Microsoft Entra ID

Use a **tenant-specific issuer**, one connection per customer tenant: `https://login.microsoftonline.com/<tenant id>/v2.0`. The multi-tenant `common` and `organizations` endpoints publish an issuer with a `{tenantid}` placeholder, which never equals the one you configure, so discovery is refused; and a tenant's ID tokens carry that tenant's id in `iss`. Entra sends no `email_verified`, so use the domain policy:

```ts
const entra: OidcConnection = {
	id: 'globex',
	issuer: 'https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0', // yours: the customer's tenant id
	client: { id: process.env['GLOBEX_CLIENT_ID']!, secret: process.env['GLOBEX_SECRET']! },
	domains: ['globex.example'],
	emailTrust: 'domain',
	revision: 1,
};
```

Ask the customer to add the `email` optional claim to the ID token, since the address is read from it. For the single-tenant preset see [Microsoft](microsoft.md).

### Google Workspace

The issuer is the same for every Google account: `https://accounts.google.com`. A connection **does not read the `hd` claim** (the `hostedDomain` option belongs to [`google()`](google.md)): what ties a connection to a Workspace is `domains`, through the e-mail trust policy. Anyone with a Google account can finish the sign-in, but only an address in `domains`, with `email_verified` true, is trusted, so a personal `@gmail.com` account cannot sign up or link by e-mail.

**Limit:** the `hd` claim is not read. An address on your domain that belongs to a personal (unmanaged) Google account also passes as verified under `claimAndDomain`. Neither the connection nor `signUp` can tell it apart today (the profile carries no `hd`), so a Google connection is not a hard Workspace boundary. If that boundary matters, wait for the per-connection Workspace check on the [roadmap](../roadmap.md).

```ts
const workspace: OidcConnection = {
	id: 'initech',
	issuer: 'https://accounts.google.com',
	client: { id: process.env['GOOGLE_CLIENT_ID']!, secret: process.env['GOOGLE_CLIENT_SECRET']! },
	domains: ['initech.example'], // the Workspace's primary domain
	revision: 1,
};
```

### Okta

The issuer is the authorization server's: `https://<org>.okta.com` for the org server, or `https://<org>.okta.com/oauth2/default` (or a custom server id) for an API access management one. Use the one whose discovery document you read. Okta sends `email_verified`, so the default policy applies.

```ts
const okta: OidcConnection = {
	id: 'umbrella',
	issuer: 'https://umbrella.okta.com/oauth2/default',
	client: { id: process.env['UMBRELLA_CLIENT_ID']!, secret: process.env['UMBRELLA_SECRET']! },
	domains: ['umbrella.example'],
	revision: 1,
};
```

## The cache

The record is read, checked and the provider built **on every `resolve`**, so an edit to a record, or its deletion, takes effect at once. What is cached is the issuer's metadata, per issuer and not per connection:

- **Discovery** is kept for 1 hour. A failed read is not kept, but the issuer is not asked again for 30 seconds.
- **At most 500 issuers** are kept (`cache.max`), the least recently used leaving first, and an issuer idle for an hour (`cache.idleMs`) is dropped.
- **The signing keys** are kept with the metadata. An ID token signed with an unknown `kid` refetches the key set only when the kept one is 60 seconds old or more; a set 300 seconds old or more is never used and is fetched again. A revoked key can therefore still be trusted for up to 5 minutes.

```ts
oidcConnections({ source, redirectUri, cache: { max: 100, idleMs: 600_000 } });
```

## Network policy

Every URL read for a connection (discovery, token, key set, pushed authorization) must be `https` with no credentials, a public host and a public address: loopback, private, link-local, metadata, CGNAT, unique-local, reserved and multicast ranges, `localhost` and single-label hosts are refused, including as IPv4-mapped or decimal forms. The host is resolved before each request and **every** address must be public. Redirects are refused, the answer must be JSON, and the body is capped (64 KiB; 256 KiB for the key set). `allowUrl` can only narrow this:

```ts
oidcConnections({
	source,
	redirectUri,
	allowUrl: (url) => url.hostname.endsWith('.okta.com') || url.hostname === 'login.microsoftonline.com',
});
```

### DNS rebinding: the connection goes to the checked address

The host is resolved once. The request then connects only to the addresses that passed the check, while the URL keeps the name: the TLS server name, the certificate check and the `Host` header are the name's. A DNS server that answers a public address to the check and a private one afterwards (DNS rebinding) is never asked a second time. The address the socket reached is compared with the checked ones before the answer is read; a mismatch is refused with the guard code `address`.

This is the default transport, and needs no option:

```ts
// No `fetch`: every request of a connection is pinned to the checked addresses.
const connections = oidcConnections({ source, redirectUri });
```

Two cases keep the platform's `fetch`, which resolves the name itself, so the connection is **not** pinned:

- **A `fetch` you pass.** The guard still checks the URL and the addresses before calling it, but your `fetch` connects where it resolves. Pass one only when you need it (a spec, an instrumented transport).
- **An HTTPS proxy in the environment** (`HTTPS_PROXY` or `https_proxy` set). The proxy resolves the name and connects, so there is no address of the application's to pin.

In both, an egress firewall or a proxy that denies private ranges is what stops a rebinding server.

The pinned transport runs on `node:https` (Node.js and Bun). It opens one connection per request, asks for an uncompressed answer (`Accept-Encoding: identity`) and follows no redirect. To allow one port only, narrow with `allowUrl`: `allowUrl: (url) => url.port === ''` keeps 443.

## Testing

`createMemoryConnections(records)` is a `ConnectionSource` over a list. Each record goes through `checkConnection`, and a duplicate id or a domain two records claim is a `TypeError` at creation.

```ts
import { createMemoryConnections, oidcConnections } from '@softistx/janus-social';

const source = createMemoryConnections([
	{
		id: 'acme-corp',
		issuer: 'https://login.acme.example',
		client: { id: 'abc', secret: 'shh' },
		domains: ['acme.example'],
		revision: 1,
	},
]);

const connections = oidcConnections({
	source,
	redirectUri: 'https://app.example.com/auth/sso/callback',
});

await connections.forEmail('Ada@ACME.example'); // 'acme-corp'
await connections.resolve('nobody'); // null
```

`forEmail` and an unknown `resolve` touch no network. A full sign-in reads the issuer's discovery document, so a spec that goes that far starts a fake issuer on a public-looking host: give `fetch` a function that answers it, and `allowUrl` stays at its default. The URL guard still resolves the host before calling your `fetch`, so either use a name that resolves to a public address or pass `resolveHost`, which replaces the DNS lookup without mocking `node:dns/promises`:

```ts
const connections = oidcConnections({
	source,
	redirectUri,
	fetch: fakeIdp,
	resolveHost: async () => ['8.8.8.8'], // a public address; a private one is still refused
});
```

Your own adapter over your table is checked the same way: `findConnection` answers `null` for an absent id and throws for a failure.

Something fails? See [troubleshooting](../troubleshooting.md#oidc-connections).
