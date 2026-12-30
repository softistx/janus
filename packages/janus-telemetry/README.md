# @softistx/janus-telemetry

[`@softistx/janus`](https://github.com/softistx/janus/tree/develop/packages/janus) on
[`@softistx/telemetry`](https://github.com/softistx/nxgt-telemetry/blob/develop/packages/telemetry/README.md): a span per
flow, per permission check and per OAuth endpoint, and the security events an audit reads — who
signed up, in and out, who was sent a sign-in code or link, why a sign-in was
refused, who was asked for a second factor and who enrolled, activated or
disabled one, which API keys were created and revoked, which users were deleted
or deactivated, whose password changed, who signed in from a new device, and
who was granted what. **Never a login, an e-mail, a password, a session
token, a one-time token, a challenge, a code, a TOTP secret, a device token
or a session id.**

```ts
import { janus } from '@softistx/janus';
import { permissions } from '@softistx/janus/permissions';
import { instrumentJanus, instrumentOAuth, instrumentPermissions } from '@softistx/janus-telemetry';

export const auth = instrumentJanus(janus({ users, hasher, ...mongo }));
export const access = instrumentPermissions(permissions({ model, store: mongo.relations }));

// With @softistx/janus-oauth: a span per endpoint, never a token or a code
export const oauth = instrumentOAuth(createOAuthServer(options));
```

The instances answer exactly as before, with the same types; everything they
do now shows up in the telemetry you installed —
`createTelemetry(…).install()`, or `@softistx/telemetry-hono`'s server span, which
the flows' spans nest under.

> **0.x.** A minor version may still change the surface; the changelog says how.

## Install

Public on npmjs:

```sh
bun add @softistx/janus-telemetry @softistx/janus @softistx/telemetry
bun add -d typescript
```

`@softistx/janus-oauth` is not a peer: `instrumentOAuth` types the server by its shape. Every other peer is required: `@softistx/janus` 0.17 (the exact range is in
`peerDependencies`), `@softistx/telemetry` (`>=0.3.0 <1`, any 0.x from 0.3.0) and
`typescript` (6 or 7). `@softistx/janus` and `@softistx/telemetry` are **peers**: one copy of `@softistx/janus`, so
`instanceof JanusError` holds, and one of `@softistx/telemetry`, so there is one
current span. Its types resolve under `"moduleResolution": "bundler"` and `"nodenext"`. `@softistx/telemetry`'s own declarations do not resolve under `nodenext` yet, so use `bundler` with it.

The `@softistx/telemetry` floor is tested, not claimed: the package's specs and
its typecheck run on `@softistx/telemetry` 0.3.0 as well, in the Floors job, on
every CI run.

## API

| Export | What it is |
| --- | --- |
| `instrumentJanus(auth)` | The same `janus()` instance, frozen, with every flow traced under its call path — `auth.signIn` as `janus.signIn`, `auth.patient.signIn` as `janus.patient.signIn` — and the security events written as logs. `cookie` stays synchronous and untraced |
| `instrumentPermissions(access)` | The same `permissions()` instance, frozen, with `can`, `list`, `grant`, `revoke` and `replace` traced, and one audit event per tuple written, granted or revoked — for `replace`, one per tuple it added and one per tuple it removed |
| `instrumentOAuth(server, options?)` | The same `createOAuthServer()` object, frozen, with a span per OAuth endpoint (`oauth.authorize`, `oauth.token`, `oauth.par`, `oauth.introspect`, `oauth.revoke`, `oauth.device`, `oauth.register`, and `oauth.deny` / `oauth.denyDevice`) and the security events of a refused client or DPoP proof. `options.attributes({ endpoint, clientId })` adds your own span attributes (a tenant id). With `createOAuthIssuers`, pass it as `instrument: (server) => instrumentOAuth(server)` |
| `InstrumentOAuthOptions`, `OAuthCall` | The options of `instrumentOAuth` (`attributes`) and what `attributes` receives: the endpoint and the client id. See [the guide](docs/guide/tracing.md#the-oauth-server) |
| `JanusLike`, `PermissionsLike`, `OAuthLike` | What each accepts: `instrumentJanus(access)` and `instrumentPermissions(auth)` do not compile. `PermissionsLike.model.subjects`, which `permissions()` answers, tells a user from a subject set; an instance without it has every `{ type, id, relation }` recorded as a set |

## What is written

### Spans

| Span | Attributes |
| --- | --- |
| `janus.<flow>`, `janus.<type>.<flow>` — `janus.secondFactor.confirm`, `janus.signInCode.confirm`, `janus.magicLink.confirm`, `janus.signInProven` and `janus.verifyEmail.proveFirst` included, the reads as well — `janus.<type>.findByEmail` and `janus.<type>.findOrCreate` among them — and a prepared request's `send()` as `janus.magicLink.prepare.send`, `janus.<type>.signUp.prepare.send` or `janus.<type>.verifyEmail.prepare.send` | `janus.user.type`; `user.id` once the answer names a user, never the address or login a read was asked for; `janus.session.renewed` for `authenticate`; `janus.signIn.status` for `signIn`, `signInCode.confirm`, `magicLink.confirm` and `signInProven` — `signedIn`, or `secondFactor` when it answered a challenge; for `stepUp.confirm`, the `user.id` of the session it stamped, never the session's id; for `authenticate` answering an API key's principal, `janus.auth.via: apiKey` and `janus.apiKey.id`, and `janus.apiKey.id` for `apiKeys.create` — the key's id, never its token, secret, hash or hint |
| `janus.can` | `janus.subject.type`, `janus.subject.id`, `janus.permission`, `janus.object.type`, `janus.object.id`, and the answer, `janus.allowed` |
| `janus.list` | the subject, `janus.permission`, `janus.object.type`, and `janus.page.items`, how many it found |
| `janus.grant`, `janus.revoke` | the object, `janus.relation`, and the subject — `janus.subject.relation` for a subject set, read as `permissions()` reads it: a user with a field named `relation` is that user, and a set on a user type is one only when `setOf()` made it |
| `oauth.authorize`, `oauth.token`, `oauth.par`, `oauth.introspect`, `oauth.revoke`, `oauth.device`, `oauth.register`, `oauth.deny`, `oauth.denyDevice` | `oauth.endpoint`; `oauth.client.id` (from the parameters or the Basic credentials, once named); `oauth.grant_type`, `oauth.resource` where the request carries them; `oauth.dpop` (a `DPoP` proof or `dpop_jkt` was sent) and `oauth.par` (the request is pushed, or `/authorize` redeems a `request_uri`) on `authorize`, `token` and `par`; `oauth.error`, the OAuth error code, on a refusal — which leaves the span `ok`. Only `temporarily_unavailable` and what is not an `OAuthError` fail it. Never a token, code, verifier, secret, e-mail or address |
| `janus.replace` | the object and `janus.relation`; the tuples it added and removed are the audit events, below, each with the object, relation and subject a `grant` or `revoke` writes — a subject set always with its `janus.subject.relation`, since a stored tuple names it |

**A refusal is an answer, not a failure.** A wrong password, a taken login, a
spent token, a denial: the span is `ok`, and a refusal carries
`janus.refusal`, its code (`MAGIC_LINK_DISABLED`, a sign-in link switched off, and `EMAIL_CHANGE_NEEDS_PROOF`, an `update` of a factor holder's e-mail, are refusals too). A failure — `STORE_FAILED`, `UNSUPPORTED`,
`PERMISSION_DEPTH`, `HASH_UNSUPPORTED`, or anything that is not a `JanusError`
— fails the span, with `janus.error.code`, and `janus.store.slot` and
`janus.store.operation` naming the store that could not answer.

### Events

Logs from the source `@softistx/janus`, each with `janus.user.type` and `user.id`
when the flow knows them — `janus.signOut` carries neither:

| Event | Severity | When |
| --- | --- | --- |
| `janus.signUp` | info | a user signed up: `signUp`, or the `send()` of a `signUp.prepare` that answered `created` (a `taken` login writes nothing), with the user type and `user.id` of the account |
| `janus.signInCode.sent` | info | `signInCode.request`, or the `send()` of a `signInCode.prepare`, issued a code, with the `user.id` it is for. A request that answered `null` writes nothing |
| `janus.phoneCode.sent` | info | `phoneCode.request`, or the `send()` of a `phoneCode.prepare`, issued a code sent to a phone, with the `user.id` it is for — none for a number that signs up on that code, only `janus.user.type`. Never the number, the code or the challenge. A request that answered `null` writes nothing |
| `janus.magicLink.sent` | info | `magicLink.request`, or the `send()` of a `magicLink.prepare`, issued a sign-in link, with the `user.id` it is for — never its token. A request that answered `null` writes nothing |
| `janus.signIn` | info | a user signed in — by `signIn`; by `signInCode.confirm`, which adds `janus.signIn.code: true`; by `phoneCode.confirm`, which adds `janus.signIn.phoneCode: true`; by `magicLink.confirm`, which adds `janus.signIn.magicLink: true`; by `signInProven`, which adds `janus.signIn.proven: true` — no credential was checked, the application carried the proof; by `secondFactor.confirm`, which adds `janus.signIn.secondFactor: true`; or by `secondFactor.recover`, which adds `janus.signIn.recoveryCode: true` and `janus.secondFactor.recoveryCodesLeft` — a count, never a code. Any of them adds `janus.signIn.newDevice: true` when `@softistx/janus` answered `newDevice: true` — a device the user had not signed in from — and never the device token |
| `janus.signIn.secondFactor` | info | the password, an e-mailed code, a sign-in link or the application's own proof was right and a second factor's code was asked for: `signIn`, `signInCode.confirm`, `magicLink.confirm` or `signInProven` answered a challenge. `janus.user.type` and the `user.id` the challenge answer carries — never the login typed |
| `janus.signIn.refused` | **warn** | a sign-in was refused, with `janus.refusal` — `CREDENTIALS_INVALID` with `janus.refusal.reason` (`unknownLogin`, `noPassword`, `wrongPassword`), `USER_INACTIVE` with the `user.id` of the deactivated user, `EMAIL_UNVERIFIED` with the `user.id` — the password was right, on an address `password.requireVerifiedEmail` has not seen verified — or a refused `secondFactor.confirm` or `signInCode.confirm`: `CODE_INVALID` with `user.id` and `janus.secondFactor.attemptsLeft` — the same attribute for both — a `TOKEN_*` code (`TOKEN_STALE` with `user.id`), `SECOND_FACTOR_NOT_ENROLLED`, or `VERSION_CONFLICT` for a write that raced. Every refusal of `signInCode.confirm` adds `janus.signIn.code: true`, every refusal of `phoneCode.confirm` adds `janus.signIn.phoneCode: true`, every refusal of `magicLink.confirm` — a `TOKEN_*` code, `USER_INACTIVE` or `VERSION_CONFLICT` — adds `janus.signIn.magicLink: true`, every refusal of `signInProven` — `USER_INACTIVE` or `NOT_FOUND` — adds `janus.signIn.proven: true`, and every refusal of `secondFactor.recover` adds `janus.signIn.recoveryCode: true` |
| `janus.signIn.throttled` | **warn** | `signIn` refused a login past its attempts in the window — `@softistx/janus`'s throttle, the right password included — with `janus.refusal: CREDENTIALS_INVALID`, `janus.refusal.reason: throttled`, `janus.user.type` and `janus.signIn.retryAfter`, the seconds until the next window. Never the login, never a `user.id`: an unknown login is throttled alike. Written instead of `janus.signIn.refused`, since no password was compared |
| `janus.mail.throttled` | **warn** | `magicLink.request`, `signInCode.request`, `phoneCode.request`, `resetPassword.request`, their `prepare`, `signUp.prepare`, `verifyEmail.prepare`, `verifyEmail.send`, `changeEmail.send` or `stepUp.request` was refused past its attempts in the window — `@softistx/janus`'s mail throttle — with `janus.refusal: MAIL_THROTTLED`, `janus.user.type`, `user.id` (the per-user flows only), `janus.mail.flow` (e.g. `magicLink.request`, or `magicLink.prepare`) and `janus.mail.retryAfter`, the seconds until the window ends (the last link or code sent still works). Never the address, nor the phone number: an unknown address is throttled alike. The span stays ok |
| `janus.secondFactor.enrolled`, `janus.secondFactor.activated`, `janus.secondFactor.disabled` | info | `enroll`, `activate` and `disable`, with the `user.id` they were called for |
| `janus.secondFactor.recoveryCodesRegenerated` | info | `regenerateRecoveryCodes`, with the `user.id` it was called for — never a code |
| `janus.avatar.set`, `janus.avatar.removed` | info | `avatar.set` and `avatar.remove`, with the `user.id` they were called for — never the avatar id. Named for the call, not the write: written whenever the call answered, including a `set` of the id the user already had and a `remove` of none, since the answer cannot tell a write from a no-op. The user event of `@softistx/janus` is the one that says a write happened |
| `janus.apiKey.created` | info | `apiKeys.create` made a key, with `janus.user.type`, the owner's `user.id` and `janus.apiKey.id` — never the token, its secret, the name, the scopes or the bound object |
| `janus.apiKey.revoked` | info | `janus.apiKey.count` is the keys the call was asked to revoke: 1 for `revoke`, the number ended for `revokeAll` and `revokeAllBound`. `apiKeys.revoke` (`janus.apiKey.id`, `janus.apiKey.count: 1`, and the `user.id` when `{ owner }` was given), `apiKeys.revokeAll` or `apiKeys.revokeAllBound` (the `user.id` and `janus.apiKey.count`); a bulk call that ended none writes nothing. `revoke` is named for the call, not the write: its answer is void, so a repeat `revoke` of the same key still writes 1. A password reset or a first proof that revokes the user's keys writes none: those flows answer no count |
| `janus.social.signIn` | info | `social.complete` opened a session, with the `user.id`, `janus.social.created` (a user was made for the account), `janus.social.linked` (this call linked it), `janus.social.replaced` (it took over an unverified user who held the e-mail, `social.unverifiedHolder`) and `janus.social.provider`, and `janus.signIn.newDevice: true` on a new device |
| `janus.social.linked` | info | `social.complete` completed a link flow, with the `user.id` and `janus.social.provider` — never the account id or its e-mail |
| `janus.social.unlinked` | info | `social.unlink` deleted a link (it answered `true`), with the `user.id` and `janus.social.provider`. `false` — nothing to delete — writes nothing |
| `janus.stepUp.asked` | info | `stepUp.request` issued a challenge, with the `user.id` and `janus.stepUp.via` — `email` when a code is to be sent, `secondFactor` when the user's app confirms it |
| `janus.stepUp.confirmed` | info | `stepUp.confirm` stamped the session as freshly confirmed, with the session's `user.id` |
| `janus.stepUp.refused` | **warn** | a step-up was refused, with `janus.refusal` — `CODE_INVALID` with `user.id` and `janus.secondFactor.attemptsLeft`, a `TOKEN_*` code, `USER_INACTIVE`, `SECOND_FACTOR_ACTIVE`, `SECOND_FACTOR_NOT_ENROLLED`, or `VERSION_CONFLICT` for an app's code sent twice at once — never the code nor the challenge |
| `janus.signOut` | info | a session was signed out |
| `janus.signOutEverywhere` | info | every session of a user was revoked |
| `janus.user.deleted` | info | a user was deleted |
| `janus.user.activated`, `janus.user.deactivated` | info | `setActive` |
| `janus.password.changed`, `janus.password.set`, `janus.password.reset` | info | the user's change, an admin's, a reset |
| `janus.email.verified` | info | an e-mail was confirmed — by `verifyEmail.confirm`, or proved on the application's own proof by `verifyEmail.proveFirst`, which adds `janus.email.proveFirst: true` and writes it only when it proved (an e-mail already proved writes nothing) |
| `janus.email.changed` | info | a user's e-mail moved, with `janus.user.type`, `user.id` and `janus.email.proved` — never the former or the new address. `changeEmail.confirm` writes it with `janus.email.proved: true` (and no `janus.email.verified` besides: the move is the proof); `update` writes it with `janus.email.proved: false` when its patch names the `email` field, even if the address turns out unchanged (the field name janus defaults to — a renamed e-mail field is not seen on `update`, nor an `update` that moved the address and then answered `STORE_FAILED` while spending the change links) |
| `janus.phone.changed` | info | a user's phone number moved, with `janus.user.type`, `user.id` and `janus.phone.proved` — never the former or the new number, the code or the challenge. `changePhone.confirm` writes it with `janus.phone.proved: true` (the move and the proof in one; the number already held and proved again writes it too, since the answer does not say which); `update` writes it with `janus.phone.proved: false` when its patch names the `phone` field, even if the number turns out unchanged (the field name janus defaults to — a renamed phone field is not seen on `update`) |
| `oauth.client.refused` | **warn** | a client failed to authenticate (`invalid_client`) at any endpoint, with `oauth.endpoint`, `oauth.client.id` and `oauth.error` — never the secret |
| `oauth.dpop.refused` | **warn** | a DPoP proof was refused (`invalid_dpop_proof`), with `oauth.endpoint`, `oauth.client.id` and `oauth.error` |
| `oauth.request.denied` | info | `deny` or `denyDevice` refused a consent, with `oauth.endpoint` — no client id, the call only has the request id |
| `janus.tuple.granted`, `janus.tuple.revoked` | info | a tuple was written by `grant`, `revoke` or `replace` — one event per tuple, `replace` one per tuple added and one per tuple removed — with the object, relation and subject |

## Traps

- **Instrument the instance you hand out.** Wrap `janus()` and
  `permissions()` where they are created, and export the wrapped ones: a
  route given the unwrapped instance is not traced.
- **The instances are copies, frozen.** `instrumentJanus(auth) !== auth`, and
  nothing can be added to it. Everything `janus()` answered is there.
- **Nothing is written without a telemetry.** With none installed, the spans
  and events go nowhere, as `@softistx/telemetry` does everywhere: the flows still
  answer.
- **A refused sign-in for bad credentials names no user.** `janus.signIn.refused`
  with `CREDENTIALS_INVALID` carries the reason and the user type, never the
  login that was tried: `@softistx/janus` throttles per login itself, and writes
  `janus.signIn.throttled` when it does; limiting per client is the
  application's, from the request. Only a refusal after the password was right, or against a
  challenge, carries `user.id`: `USER_INACTIVE`, a `CODE_INVALID`,
  `TOKEN_STALE` or `SECOND_FACTOR_NOT_ENROLLED`. Nor does
  `janus.signInCode.sent` or `janus.magicLink.sent` name the address: a
  request for nobody writes nothing at all — until the mail throttle refuses it,
  and `janus.mail.throttled` carries no address either.
- **An API key is never written, only its id.** A span or event for a key
  carries `janus.apiKey.id` and, for `authenticate`, `janus.auth.via: apiKey`:
  never the token, `${prefix}${id}_${secret}`, the secret, its hash or the hint.
  The id names the key and opens nothing; the rest would. Alert on a revoked
  key still presented, from the id, never by logging what was presented.
- **A wrong code is a warning, not a failure.** `CODE_INVALID` leaves the
  `janus.secondFactor.confirm`, `janus.secondFactor.recover` or
  `janus.signInCode.confirm` span `ok`, and
  writes `janus.signIn.refused` with `janus.secondFactor.attemptsLeft` — named
  so for an e-mailed code too: alert on a user whose count reaches `0` again
  and again, not on the span. **Every** refusal of `signInCode.confirm`
  carries `janus.signIn.code: true` — `CODE_INVALID`, a `TOKEN_*` code
  including `TOKEN_STALE`, `USER_INACTIVE` and `VERSION_CONFLICT` alike — so
  a filter on the mark sees the whole e-mailed-code flow.
- **A spent sign-in link is a warning too.** `magicLink.confirm`'s refusals
  leave its span `ok` and write `janus.signIn.refused` with
  `janus.signIn.magicLink: true`. Many `TOKEN_SPENT` on links never
  confirmed twice by your users is the sign of a mail scanner opening them:
  confirm from a `POST`, never from the link's `GET`.
- **`janus.signIn.newDevice` is only as good as the `device` given.** It is
  written when the answer says `newDevice: true`, which needs
  `janus({ devices })` and a sign-in given `{ device }`: a sign-in given no
  device carries no mark, whatever browser it came from. Absent means *not
  new, or not tracked* — never "known".
- **A prepared request is traced when `prepare` answers it.** The `{ send() }`
  that `magicLink.prepare`, `signInCode.prepare`, `resetPassword.prepare`,
  `verifyEmail.prepare` or `signUp.prepare` answers is a traced copy, frozen, so its `send()` is a span of its own —
  `janus.magicLink.prepare.send`, often after the visitor's request ended — and
  writes `janus.magicLink.sent` or `janus.signInCode.sent`. A second `send()`
  is a `TypeError`, which fails its span: the calling code's bug, not a
  refusal. Needs `@softistx/janus` 0.20; `signUp.prepare`, `verifyEmail.prepare`
  and the `EMAIL_UNVERIFIED` code need the release that added them.
  **`signUp` stays callable once traced**: a function that carries flows of
  its own (`signUp.prepare`) is traced as a function and keeps them, nested
  flows traced in turn. `signUp.prepare(...).send()` writes `janus.signUp` for
  an account created, never the token, the address or the password.
- **One copy of `@softistx/janus`.** A refusal is told from a failure by
  `instanceof JanusError`: with a second copy installed, every wrong password
  fails its span.

## Documentation

- [Tracing Janus](docs/guide/tracing.md) — wiring it with a Hono app, reading the spans and events, the audit trail, a sign-in with a second factor, an e-mailed code or from a new device
- [Troubleshooting](docs/troubleshooting.md) — what you see, why, and the fix
- [Roadmap](docs/roadmap.md) — what is next, and what is not planned

## Type safety, counted

Six plausible mistakes are refused by the compiler, each with a
`@ts-expect-error` case in `test/types/instrument.ts`. Three are refusals of
`@softistx/janus` that must survive instrumenting, since an instrumented
instance is typed as the one it wraps:
- a sign-in without its password;
- a user type the instance does not have;
- a permission the model does not declare.

Three are this package's own:
- something other than a `janus()` instance passed to `instrumentJanus`;
- a `permissions()` instance passed to `instrumentJanus`;
- a `janus()` instance passed to `instrumentPermissions`.

## Licence

MIT
