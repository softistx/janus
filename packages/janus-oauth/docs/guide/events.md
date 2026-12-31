# Events

`createOAuthServer({ events })` reports what happens on the server (a grant, a denial, a reused refresh token, a client that failed to log in, a device decision, a token exchange, a client credentials token, a registration) to a listener you write. Use it for an audit trail, alerts, or to feed webhooks. This package only **emits**; delivery (HTTP, retries, signing) is the job of the webhooks package, which is planned to take these events (see the [roadmap](../roadmap.md)). Until then, deliver them from your own listener.

```ts
import { createOAuthServer, type OAuthEvent } from '@softistx/janus-oauth';

const oauth = createOAuthServer({
  auth,
  store,
  issuer: 'https://id.example.com',
  resources,
  events: async (event: OAuthEvent) => {
    await audit.insert({ id: event.id, type: event.type, at: event.occurredAt, ...event.data });
  },
});
```

`events` is a listener, sync or async, or a **list** of listeners (called in order, each awaited). It is called after the write it reports and before the flow answers, so a listener that stores the event durably has done so by the time the caller gets its answer.

## The event

```ts
interface OAuthEvent {
  id: string;           // a UUIDv7 minted for this event: the key to deliver it once
  type: OAuthEventType;
  occurredAt: Date;     // on the server's clock
  issuer: string;       // the issuer of the server that emitted it
  clientId?: string;
  userId?: string;
  data: Readonly<Record<string, unknown>>;
}
```

Events hold **ids, codes and names, never a token, a client secret, a signing key or an IP address.** `issuer` is the server's issuer, so one listener passed to every issuer of `createOAuthIssuers` (in each `build`) can tell them apart.

| Type | Emitted by | `clientId` / `userId` | `data` |
| --- | --- | --- | --- |
| `oauth.grant.created` | `approve`, `approveDevice` (also over a standing grant) | both | `grantId`, `resource`, `scopes`, `via` (`'authorization_code'` or `'device'`) |
| `oauth.grant.revoked` | `grants.revoke` (`reason: 'user'`), `grants.revokeAll` (`'user.all'`, one event with `count`, none when nothing was revoked), `grants.revokeAllBound` (`'user.bound'`, one per grant), `grants.revokeForClient` (`'client'`, one event with `count`), the revocation endpoint for a refresh token that leaves no token on the grant (`'token'`), `grants.undoApproval` (`'approval.undone'`), `approveDevice` refused as raced after the device took its tokens, when the grant still stood (`'approval.raced'`) | as known | `reason`, and `grantId` or `count` |
| `oauth.chain.revoked` | the revocation endpoint for a refresh token whose grant stands: only that sign-in's tokens ended (also on a repeated call, with zeros) | both | `grantId`, `accessTokens`, `refreshTokens` (what this call ended) |
| `oauth.grant.restored` | `grants.undoApproval`, when it put the earlier consent back | both | `grantId`, `resource`, `scopes` (those restored), `reason` (`'approval.undone'`) |
| `oauth.request.denied` | `deny` | client | `resource` |
| `oauth.refresh.reused` | a spent refresh token shown again: the grant is revoked, unless its session had already been ended with `revokeSession`, which revokes nothing more, or the reuse fell inside [`lifetimes.refreshReuseGrace`](refresh-and-grants.md#a-grace-for-concurrent-refreshes), among the first 20 uses of that token, and a new pair was issued | both | `grantId`, and `sessionEnded: true` in the ended-session case or `tolerated: true` in the grace one (each absent otherwise) |
| `oauth.client.loginFailed` | a client that failed to authenticate with credentials | the client id it presented | `reason`: `'unknown_client'`, `'wrong_secret'` or `'secret_missing'` |
| `oauth.device.decided` | `approveDevice`, `denyDevice` | client, and the user when approved | `decision` (`'approved'` or `'denied'`), `grantId` when approved |
| `oauth.token.exchanged` | the token exchange grant, once the new token is stored | the exchanging client, the subject's user | `grantId`, `resource`, `mode`, `scopes` |
| `oauth.token.issued` | the client credentials grant, once the client-only token is stored | the client; **no `userId`**, the token has no user | `grantId`, `resource`, `scopes` |
| `oauth.session.revoked` | `revokeSession` | **no `clientId` or `userId`**: a session may hold grants of several clients | `sid`, `codes`, `deviceAuthorizations`, `accessTokens`, `refreshTokens` (what this call ended) |
| `oauth.client.registered` | `createClient`, dynamic registration | the new client | `via` (`'createClient'` or `'dynamic'`), `name` |

Not reported: the revocation of a grant after an authorization code is replayed or a revoke races a rotation (only a reused refresh token is), a client created by `store.upsertClient` or fetched from a metadata document, the revocation of an access token alone, a consent that narrows a grant (its sweep is part of `grant.created`), and a refused request.

## A listener that fails

A listener that throws or rejects fails nothing: the write has landed and the flow answers as it would have. The failure is a process warning with the code `OAUTH_EVENT_FAILED` naming the event type and id, never silence; the remaining listeners still run.

```ts
process.on('warning', (w) => {
  if (w.code === 'OAUTH_EVENT_FAILED') metrics.increment('oauth.event.failed');
});
```

Because listeners are awaited, a slow one slows the request, including a refused one (`oauth.client.loginFailed` is sent by unauthenticated callers): queue the event and return. The warning names the error's class only, never its message, so it cannot leak what the listener saw; log the details in the listener.

## Several issuers

Give each issuer's options the same listener; `event.issuer` names the server.

```ts
createOAuthIssuers({
  resolve,
  build: async (tenant) => ({ ...(await optionsOf(tenant)), events: audit }),
});
```

## Traps

- `clientId` on `oauth.client.loginFailed` is the value the caller presented, unvalidated: treat it as untrusted text.
- `data.name` (a registered client's name) is text the client supplied: treat it as untrusted if you render it.
- A wiring mistake (`events` neither a function nor an array of functions) is a `TypeError` when `createOAuthServer` is called.
- `oauth.refresh.reused` and `oauth.client.loginFailed` fire for every attempt: rate limit or aggregate in the listener before alerting.
- With `lifetimes.refreshReuseGrace`, a `tolerated: true` reuse revoked nothing. It is usually a client refreshing twice at once, but a stolen token used inside the window looks the same, and the chain it was given raises no later reuse: watch these rather than drop them. Past 20 uses of one token, the next is reported without `tolerated` and revokes the grant.
- `grants.revokeAll` and `grants.revokeForClient` send one event with a `count`, since the store answers only the number.
