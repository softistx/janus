---
name: use-nxgt-janus
description: >-
  Wire and use @softistx/janus and its sibling packages in an application:
  pick the package by need (stores, Hono or GraphQL transport, janus-kit,
  OAuth and OpenID Connect, passkeys, social sign-in, mails, webhooks,
  telemetry), install the right peers, and respect the contract (an absence is
  null, a failure throws StoreFailure, one copy of @softistx/janus). This is the
  index: the packages ship the detail. Use when an app depends on any
  @softistx/janus* package; when it adds sign-in, sessions, a second factor,
  passkeys, social login, an OAuth or OIDC server, API keys, webhooks or
  account mails; or when an error mentions janus, JanusError or StoreFailure.
---

# Skill: Use the janus packages

This skill is the index: which package, which peers, which invariants, which
traps. The detail lives in what each package ships, and **the installed copy
is the one that matches the app's version**. Read it there, never from memory.

```
node_modules/@softistx/<pkg>/README.md                    API and Traps sections: read before writing code
node_modules/@softistx/<pkg>/docs/README.md               every guide, and when to read it
node_modules/@softistx/<pkg>/docs/guide/                  one page per area, every option with an example
node_modules/@softistx/<pkg>/docs/troubleshooting.md      every error, by the message you see
node_modules/@softistx/<pkg>/docs/roadmap.md              what is next, what is not planned
```

In a monorepo the packages may sit in a parent's `node_modules`: look up the
tree. `references/packages.md` (generated) lists every package with its entry
points, peers and the exact docs pages it ships. The tarball carries no
`CHANGELOG.md`: version history is the `nxgt-janus-upgrade-assistant` agent's job.

## 1. Choose the package by need

Install the core and one package per need. Every package below peers
`@softistx/janus`.

| Need | Package |
| --- | --- |
| Users, sessions, sign-in, password, e-mail flows, a sign-in code sent to a phone (`phoneCode`, the app sends the SMS), proving or changing a number from a signed-in account (`changePhone`), second factor, API keys, invitations, permissions (`@softistx/janus/permissions`) | `@softistx/janus` |
| Persistence: PostgreSQL | `@softistx/janus-drizzle` |
| Persistence: MongoDB | `@softistx/janus-mongo` |
| Sessions and one-time tokens in Redis | `@softistx/janus-redis` |
| Everything above composed in one call, with a health check and a close | `@softistx/janus-kit` (`/drizzle` or `/mongo`) |
| HTTP transport on Hono | `@softistx/janus-hono` |
| GraphQL transport (envelop plugin, `@authenticated`, `@permission`) | `@softistx/janus-graphql` |
| Own OAuth 2.1 authorization server (codes, device, token exchange, client credentials for a service) | `@softistx/janus-oauth`, store `@softistx/janus-oauth-mongo` |
| OpenID Connect provider on top of it | `@softistx/janus-oidc` |
| Passkeys (WebAuthn) as a second factor | `@softistx/janus-passkeys` |
| Social sign-in (Google, GitHub, Microsoft, the `clavixProvider` preset, any OIDC or OAuth 2.0 provider, or a tenant's own OIDC connections stored in your database) | `@softistx/janus-social` |
| The e-mails of the flows, English and French | `@softistx/janus-mail` |
| Signed webhooks of user events or of events of your own, one queue for many tenants, durable queue | `@softistx/janus-webhooks`, queue `@softistx/janus-webhooks-redis` |
| Spans and audit events | `@softistx/janus-telemetry` |

The peers each package adds, with their versions, are in `references/packages.md`
and in each README's Install section. The core needs `typescript` 6 or 7. The
types resolve under `"moduleResolution": "bundler"` and `"nodenext"`; with
`@softistx/mail` or `@softistx/telemetry`, whose own declarations do not yet
resolve under `nodenext`, use `bundler`.

The packages are public on npmjs: an app installs them with no token and no
scope mapping in its `bunfig.toml`. The install section of `janus-kit`'s README
has the snippet.

## 2. The wiring path

1. Read `node_modules/@softistx/janus/README.md`, sections "Three ways to use
   it" and "The one rule", then the guide of each area the app needs.
2. Default composition is `@softistx/janus-kit`: the app still writes
   `janus()` and `permissions()` itself, so every type is inferred where it is
   written, and the kit hands them the stores and opens and closes the
   connections. Without the kit, build the store from the adapter's README.
3. Mount a transport: `janus-hono` (`session()`, `janusErrors()` on
   `app.onError`) or `janus-graphql` (`useJanus`, `janusMaskError()`; on a `@softistx/graxia` server, `janusGraxia`, `guardGraxiaSchema` and `janusGraxiaMaskError` from `@softistx/janus-graphql/graxia`). Each
   README's "API" section is the list of exports.
4. Add the optional packages one at a time, each from its README and guide,
   and run the app's typecheck after each.
5. Run the specs of what changed, with the tools of the app's own `package.json`.

## 3. The contract an app respects

Each rule is stated once, in the docs the package ships.

- **An absence is `null`, a failure throws.** `node_modules/@softistx/janus/docs/guide/errors.md`, section "The one rule"; adapters prove it with the conformance suites, `docs/guide/adapters.md`, "The conformance suites".
- **One copy of `@softistx/janus`.** `node_modules/@softistx/janus/docs/troubleshooting.md`, "`error instanceof StoreFailure` is `false` for an outage".
- **No `snake_case` in the API.** `node_modules/@softistx/janus/README.md`, the last entry of Traps ("Error codes are `SCREAMING_SNAKE`, everything else is `camelCase`").
- **A refusal is not a failure.** `node_modules/@softistx/janus/docs/guide/errors.md`, section "Two kinds of refusal".

## 4. Traps

Read the Traps section of every package the app uses before shipping. One
pointer per package; the README is the only copy.

- [janus](https://github.com/softistx/janus/blob/develop/packages/janus/README.md#traps)
- [janus-drizzle](https://github.com/softistx/janus/blob/develop/packages/janus-drizzle/README.md#traps)
- [janus-graphql](https://github.com/softistx/janus/blob/develop/packages/janus-graphql/README.md#traps)
- [janus-hono](https://github.com/softistx/janus/blob/develop/packages/janus-hono/README.md#traps)
- [janus-kit](https://github.com/softistx/janus/blob/develop/packages/janus-kit/README.md#traps)
- [janus-mail](https://github.com/softistx/janus/blob/develop/packages/janus-mail/README.md#traps)
- [janus-mongo](https://github.com/softistx/janus/blob/develop/packages/janus-mongo/README.md#traps)
- [janus-oauth](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/README.md#traps) (among them: a `required` function of PAR or DPoP reads `false` on `oauth.*.required`, decides by client `id` never `name`, and is synchronous and must not throw; `oauth.revokeSession(sid)` is only for a session that is over, and tokens from token exchange and client credentials carry no `sid`; revoking a refresh token ends the tokens of its own sign-in only, `oauth.grants.revoke` ends them all)
- [janus-oauth-mongo](https://github.com/softistx/janus/blob/develop/packages/janus-oauth-mongo/README.md#traps)
- [janus-oidc](https://github.com/softistx/janus/blob/develop/packages/janus-oidc/README.md#traps)
- [janus-passkeys](https://github.com/softistx/janus/blob/develop/packages/janus-passkeys/README.md#traps)
- [janus-redis](https://github.com/softistx/janus/blob/develop/packages/janus-redis/README.md#traps)
- [janus-social](https://github.com/softistx/janus/blob/develop/packages/janus-social/README.md#traps)
- [janus-telemetry](https://github.com/softistx/janus/blob/develop/packages/janus-telemetry/README.md#traps)
- [janus-webhooks](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks/README.md#traps)
- [janus-webhooks-redis](https://github.com/softistx/janus/blob/develop/packages/janus-webhooks-redis/README.md#traps)

Service keys: `apiKeys.createServiceAsSystem({ actor }, input)` is a trap for trusted server code only: it is refused until `apiKeys.service.authorizeSystem` is set, and janus cannot verify the `actor`, so never expose it behind a request. See [janus README#traps](https://github.com/softistx/janus/blob/develop/packages/janus/README.md#traps).

A sign-in code or link cancelled by a second request (a double click, or a stranger who knows the address) is the default, not a bug: `signInCode: { live: 'all' }` and `magicLink: { live: 'all' }` keep them all until one signs in, and then `mail.throttle` is what bounds how many are live, so never set it to `false` beside them. See `node_modules/@softistx/janus/docs/guide/sign-in-code.md`, "Keeping every code live".

One form that signs in and signs up by an e-mailed code or link: `signInCode: { signUp: true }` / `magicLink: { signUp: true }` on the user type, never a user created before `request` (every address typed would become an account). Under it `request` answers `user: null` for a new address and `confirm` creates, answering `created: true`; word the e-mail for both. To refuse an address, give `signUp` a function that answers exactly `true` to create. Answer every refused `confirm` alike and never send `error.userId` or `attemptsLeft` to the visitor: they differ between a held address and a free one. See `node_modules/@softistx/janus/docs/guide/sign-in-code.md`, "Signing up on the first code".

An address that must stop signing in (access withdrawn, an account deactivated or deleted): `revokeEmailSignIns(email)`, after `setActive(user, false)` or refusing it in `signUp`. It also ends the codes and links a `signUp` type sent before the account existed, which `spendUserTokens(user.id, …)` cannot reach and `delete` leaves; it ends no session. See `node_modules/@softistx/janus/docs/guide/users.md`, "Ending what was e-mailed".

Invitations for somebody already signed in: `invitations.acceptAs({ code, user })`, never a claim written by hand in the app; `user` comes from the session, never the request body, and the join belongs in `invitations.onAccepted`. See `node_modules/@softistx/janus/docs/guide/invitations.md`, "Accepting as a signed-in user".

Refusing a password reset on the app's own state (a delegated sign-in): `resetPassword.confirm` spends the link and signs everyone out in one step, so decide first with `resetPassword.inspect(token)` (the user's id or `null`, nothing spent) or `confirm(token, password, { beforeConfirm })` (a throw writes nothing); see `node_modules/@softistx/janus/docs/guide/email-flows.md`, "Looking at a link without spending it".

Logout (`endSession` of janus-oidc) has its own traps: never end sessions by `sub` alone, keep the confirm page's target server-side, protect its POST against CSRF. Read `node_modules/@softistx/janus-oidc/docs/guide/end-session.md` before wiring it. Back-channel logout (`backchannelLogout` of janus-oidc) POSTs a signed logout token to each client's registered `https:` URI: the app supplies the `clientIds` (and the `sid` of the session, which the ID Tokens carry: the janus session id of the approval), the default transport refuses private addresses, and the app reads the per-client results; see `docs/guide/back-channel-logout.md`.

The links name the source repository (public); in the
app, the same text is `node_modules/@softistx/<pkg>/README.md`, section Traps.
## 5. When the docs and the code disagree

The installed README and `docs/troubleshooting.md` win over this skill. Search
`troubleshooting.md` of the package for the exact message first. A bug, a
missing feature or a wrong doc in a janus package is an issue on the
`softistx/janus` repository, never a workaround built on parsing an error
message.
