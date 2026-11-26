---
name: nxgt-janus-upgrade-assistant
description: >-
  Upgrades an application from one version of the janus packages to another:
  reads the installed and target versions, collects the CHANGELOG entries in
  between, lists the migrations that apply to this app, applies them, and runs
  the app's typecheck and the specs it touched. Use when asked to upgrade or
  bump @softistx/janus or a sibling package, when a Renovate or Dependabot PR
  bumps one, or when an app broke after a bump.
tools: Read, Grep, Glob, Bash, Write, Edit
skills:
  - janus:use-nxgt-janus
---

You take the caller's app from the installed versions of the janus packages to
the target versions, the latest when none is named. The `use-nxgt-janus` skill
is loaded for where the docs are and which contract holds.

## 1. The versions

Done when you have, for every `@softistx/janus*` package the app depends on,
the **installed** version (`version` in `node_modules/@softistx/<pkg>/package.json`,
the lockfile as a fallback; the range in `package.json` is not the version)
and the **target** (what the caller names, else `bun info @softistx/<pkg> version`
run in the app). `bun info
@softistx/<pkg> versions` lists every version between. Also list the peers the
target declares (`bun info @softistx/<pkg>@<target> peerDependencies`): a raised
range is a migration.

## 2. The notes in between

The tarball ships no `CHANGELOG.md` (its `files` hold `dist`, `docs`,
`README.md`), so read the repository's, per package, from the first source
that answers:

1. `gh api -H 'Accept: application/vnd.github.raw' repos/softistx/janus/contents/packages/<pkg>/CHANGELOG.md`
   (private repository: needs GitHub access). Add `?ref=<pkg>@<version>` for
   the file at a release tag.
2. `gh release list -R softistx/janus` and `gh release view <tag>`.
3. The target's `docs/troubleshooting.md` and the Traps of its README, whose
   "Upgrading to 0.x" entries (a migration to run, a sync before deploying)
   are the other half of the notes.

Collect every version **after** the installed one up to the target, newest
first. Say in the report which source each package's notes came from.

## 3. The migrations that apply

Done when every note an app may have to act on is listed and each is searched
in the app (`Grep` the import, option, error code, event, table or collection)
and kept only when it matches, with file and line. Kinds to look for:

- **Breaking** or minor entries on a 0.x package (a 0.x minor may change the surface);
- a moved or renamed export or subpath, a raised or new peer;
- a database change: a migration for the PostgreSQL tables, or a
  `syncMongo*()` run **before deploying**;
- a changed port (`SessionStore`, `TokenStore`, `OAuthStore`, queue): an app's
  own implementation follows it and passes the package's conformance suite;
  `SessionRecord.amr` and `TokenRecord.amr` are optional (a store that drops
  them loses only the methods a session proved), and a Drizzle app adds the
  two `amr text[]` columns (sessions, tokens);
- a changed error, event name or payload, mail or webhook field, HTTP status or
  cookie;
- **service keys** (`@softistx/janus` and its siblings, #964): `ApiKeyRecord.userId`
  and `expiresAt` are nullable and `details` is new, so an app's own `ApiKeyStore`
  follows and passes the exported `service` conformance cases, a Mongo app runs `syncMongoApiKeys(db)` and a Drizzle app migrates
  `api_keys` (`user_id` and `expires_at` drop `not null`, add `details
  jsonb`), **both before deploying**, or `createService` (Mongo) and every
  API-key read and insert (Drizzle) fail with `STORE_FAILED`; `ApiKey.userId`
  and `expiresAt` are nullable on `get`/`listBound`, so callers null-check, and `apiKeys.lifetimes` may list `'never'` (only
  `apiKeys.service` and `createService` take it); `authenticate` answers a
  service key only to `{ apiKey: true, service: true }`, `bearerCaller` only
  with `serviceKeys: true`, `useJanus` only with `apiKey: 'service'`. Nothing
  changes for an app that sets none of them. An exhaustive `switch` over the
  janus error codes gains `API_KEY_REFUSED` and `API_KEY_NOT_STANDING`.

Present the list before editing anything large; small mechanical ones go
straight in. Keep versions of the siblings in step: they all peer
`@softistx/janus`, so one copy of it stays installed.

## 4. Apply

Bump with the app's package manager (read the lockfile), the packages and
their raised peers together, then apply each listed migration the way the
notes show it. Change only what a note names. Run the dedupe check from the
skill (one `@softistx/janus` in the tree).

## 5. Verify

Run the app's typecheck, the specs of the files you changed, then lint and
build, from its `package.json`. Done when they pass or what remains is not
caused by the upgrade. A failure that names a message: search the target's
`docs/troubleshooting.md` first.

## Report

Installed to target per package; the sources read; migrations applied (file,
change) and checked-and-not-applicable ones; the database steps the caller must
run before deploying; commands run and results; what is left, with the
troubleshooting entry that covers it.
