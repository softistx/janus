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
`CHANGELOG.md`: version history is the `janus-upgrade-assistant` agent's job.

## 1. Choose the package by need

Install the core and one package per need. Every package below peers
`@softistx/janus`.

| Need | Package |
| --- | --- |
| Users, sessions, sign-in, password, e-mail flows, second factor, API keys, invitations, permissions (`@softistx/janus/permissions`) | `@softistx/janus` |
| Persistence: PostgreSQL | `@softistx/janus-drizzle` |
| Persistence: MongoDB | `@softistx/janus-mongo` |
| Sessions and one-time tokens in Redis | `@softistx/janus-redis` |
| Everything above composed in one call, with a health check and a close | `@softistx/janus-kit` (`/drizzle` or `/mongo`) |
| HTTP transport on Hono | `@softistx/janus-hono` |
| GraphQL transport (envelop plugin, `@authenticated`, `@permission`) | `@softistx/janus-graphql` |
| Own OAuth 2.1 authorization server | `@softistx/janus-oauth`, store `@softistx/janus-oauth-mongo` |
| OpenID Connect provider on top of it | `@softistx/janus-oidc` |
| Passkeys (WebAuthn) as a second factor | `@softistx/janus-passkeys` |
| Social sign-in (Google, GitHub, Microsoft, any OIDC or OAuth 2.0 provider) | `@softistx/janus-social` |
| The e-mails of the flows, English and French | `@softistx/janus-mail` |
| Signed webhooks of user events, durable queue | `@softistx/janus-webhooks`, queue `@softistx/janus-webhooks-redis` |
| Spans and audit events | `@softistx/janus-telemetry` |

The peers each package adds, with their versions, are in `references/packages.md`
and in each README's Install section. The core needs `typescript` 6 or 7 and
`"moduleResolution": "bundler"`.

The packages are private on GitHub Packages: the app's `bunfig.toml` points
the `@softistx` scope at `https://npm.pkg.github.com/` with a `read:packages`
token (`$GITHUB_TOKEN`). The install section of `janus-kit`'s README has the
snippet.

## 2. The wiring path

1. Read `node_modules/@softistx/janus/README.md`, sections "Three ways to use
   it" and "The one rule", then the guide of each area the app needs.
2. Default composition is `@softistx/janus-kit`: the app still writes
   `janus()` and `permissions()` itself, so every type is inferred where it is
   written, and the kit hands them the stores and opens and closes the
   connections. Without the kit, build the store from the adapter's README.
3. Mount a transport: `janus-hono` (`session()`, `janusErrors()` on
   `app.onError`) or `janus-graphql` (`useJanus`, `janusMaskError()`). Each
   README's "API" section is the list of exports.
4. Add the optional packages one at a time, each from its README and guide,
   and run the app's typecheck after each.
5. Run the specs of what changed, with the tools of the app's own `package.json`.

## 3. The contract an app respects

- **An absence is `null`. A failure throws.** A store that cannot answer
  (refused connection, timeout, failover) throws `StoreFailure`; answer 503.
  Mapping it to a 404, `null` or `false` turns an outage into a silent lockout.
  An app's own `SessionStore`, `TokenStore` or adapter never writes
  `try { … } catch { return null }`, and runs the core's conformance suite
  (`@softistx/janus/conformance`).
- **One copy of `@softistx/janus`.** `StoreFailure` crosses packages and is
  tested with `instanceof`. Two copies and every outage reads as an ordinary
  refusal. The core is a peer of every sibling, so the app installs it
  once and dedupes it: `bun pm ls @softistx/janus` (or `npm ls`, `pnpm why`)
  shows one version, and an override or resolution pins it in a monorepo.
  `janus-telemetry`'s Traps say the same for its `instanceof`.
- **No `snake_case` in the API.** Fields are camelCase; wire names of OAuth and
  OpenID Connect are the protocols' own.
- **A refusal is not a failure.** `JanusError` is a flow refusal (wrong code,
  expired token), `StoreFailure` an outage. Transports map both; an app that
  catches around them keeps the difference.

## 4. Traps

Read the Traps section of every package the app uses before shipping. One
pointer per package; the README is the only copy.

- [janus](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/README.md#traps)
- [janus-drizzle](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-drizzle/README.md#traps)
- [janus-graphql](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-graphql/README.md#traps)
- [janus-hono](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-hono/README.md#traps)
- [janus-kit](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-kit/README.md#traps)
- [janus-mail](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-mail/README.md#traps)
- [janus-mongo](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-mongo/README.md#traps)
- [janus-oauth](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/README.md#traps)
- [janus-oauth-mongo](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth-mongo/README.md#traps)
- [janus-oidc](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oidc/README.md#traps)
- [janus-passkeys](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-passkeys/README.md#traps)
- [janus-redis](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-redis/README.md#traps)
- [janus-social](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-social/README.md#traps)
- [janus-telemetry](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-telemetry/README.md#traps)
- [janus-webhooks](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-webhooks/README.md#traps)
- [janus-webhooks-redis](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-webhooks-redis/README.md#traps)

The links name the source repository (private: GitHub access needed); in the
app, the same text is `node_modules/@softistx/<pkg>/README.md`, section Traps.

## 5. When the docs and the code disagree

The installed README and `docs/troubleshooting.md` win over this skill. Search
`troubleshooting.md` of the package for the exact message first. A bug, a
missing feature or a wrong doc in a janus package is an issue on the
`softistx/nxgt-janus` repository, never a workaround built on parsing an error
message.
