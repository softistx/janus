# AGENTS.md

`janus` is an **embeddable, typed alternative to the Ory suite**: a library
the application runs in its own process, whose persistence is a port the
developer may implement, with official adapters for the databases this
organisation already runs. Two modules — users first (`janus()`: sign-up,
sign-in, sessions, e-mail verification, password reset, several kinds of user
in one instance), permissions second: embedded relationship-based access
control on Zanzibar's data model without its infrastructure, plus relations
read from the application's own data and conditions written in TypeScript.

The surface is **flow-shaped and deliberately not Kratos's**: `user.email`, not
`identity.traits.email`; `auth.signIn(...)`, not a credential identifier
derived from a schema annotation. Kratos is what this replaces, not the model
to follow.

It is **published under `@softistx` to registry.npmjs.org only** (owner,
2026-11-19: no npm.softistx.com or GitHub Packages publish, no dual publishing; every package is public on npmjs, owner, 2026-12-01),
through CI's `publish.yml`. The parc will be its first user, not its audience. Two things follow from that and they are the
reason most of this file exists: a published entry point is a promise, and
**type safety is the selling point**, which means it has to be measured rather
than claimed.

The owner's global rules in `~/.claude/CLAUDE.md` apply here: worktrees,
commits, integration branches, merges and releases, and questions to the
owner. This file states only what is this repository's own and declares no
departure from them.

Read this file, then the README of the package you touch —
`packages/<name>/README.md`, starting with `packages/janus/README.md`.

---

## Why this repository has a port and nxgt-data does not

`nxgt-data/AGENTS.md` forbids what this repository *is*:

> Every package is standalone: it depends on no sibling, only on the library it
> wraps, as a peer. […] Another database library is another package. […] Never
> factor across packages.

Under those rules there is no persistence port to reuse — and there must not be
one. The divergence is deliberate, and here is the argument:

> nxgt-data wraps libraries. Each package's input is a driver the application
> already chose, so a port there would be an abstraction over something the
> consumer can already see. Janus's input is a **behaviour** — storage — and its
> consumers are other repositories, not people who read its source. **The port is the product.**

What nxgt-data forbids and this repository keeps forbidding: **factoring across
packages**. `@softistx/janus-mongo` depends on `@softistx/janus` as a **required
peer**, exactly as `@nxgt/mongo-kit` depends on `@softistx/mongo`, and **defines no
class of its own** — it throws the peer's, so `instanceof` holds across the two.

**An adapter or integration reaches the library it wraps as a peer too, by
range.** Every package here that wraps one of nxgt-data's packages peers it —
`@softistx/mongo` in `janus-mongo`, `@softistx/redis` in `janus-redis` and
`janus-webhooks-redis`, `@softistx/drizzle` in `janus-drizzle`, all three in
`janus-kit`, `@softistx/mail` in `janus-mail` — and so does the driver beneath it
(`mongodb`, `drizzle-orm`). The
application already opened its connection with that library, and the package
must wrap *that* connection, not install a second copy beside it. A sibling
the kit wires internally is the one exception, by design: `@softistx/janus-redis`
is a dependency of `janus-kit`, since the application never imports it —
while the libraries beneath it stay peers. For a
wrapped nxgt `0.x` library — nxgt-data's packages, and `@softistx/telemetry` from
nxgt-telemetry — the range is `>=<floor> <1`: `>=0.30.1 <1`, `>=0.14.0 <1`,
`>=0.8.0 <1`, and `>=0.3.0 <1` for `@softistx/telemetry` in the integration
`janus-telemetry`. A caret on a `0.x` version admits a single minor
(`^0.4.2` stops at `0.5.0`), and every minor upstream would then force a
release here. The same package sits in `devDependencies`, and `bun.lock` holds
the version the pull request job's specs run on — npm's `latest` when the lock was last
refreshed: `@softistx/redis` 0.19.0 (lock refreshed 2026-11-12) and `@softistx/mongo` 0.28.0, and on 2026-11-05
`@softistx/drizzle` 0.8.0 and `@softistx/telemetry` 0.3.0 — the first three peer
`typescript` `^6.0.3 || ^7.0.0`; `@softistx/telemetry` 0.3.0 may still peer
`^6.0.3`. The test servers stay this repository's own `test/server.ts`, not
`@softistx/redis/testing` (since 0.8.0): the floors job runs the same specs on
`@softistx/redis` 0.14.0, which has no such subpath. The newest end of each range is the `Newest
peers` job's, below. Every floor sits below the lock and is tested in CI by
the nightly workflow, on the floor's tarball from its registry (registry.npmjs.org for every scope, no token), outside the lock
(`scripts/run-on-peer-floor.ts`), each suite with its typecheck: for
`@softistx/mongo`, the `Oldest driver` job's step *Run the mongo specs and
typecheck on @softistx/mongo 0.30.1* (the four packages that peer it, on driver
7.0.0, since no version below 0.36.0 accepts the driver 8 the lock holds), and
for the others the `floors` job's
`@softistx/redis` 0.14.0, `@softistx/drizzle` 0.8.0 and `@softistx/telemetry` 0.3.0 steps,
each with the adapters that peer it and the kit's whole suite.
`@softistx/mail`, from
nxgt-mail, peers `janus-mail` at `>=1.5.0 <2` — 1.1.0 was the first version with
`createMailRenderer({ files })` and the exported `MANIFEST_FORMAT` (raised to 1.3.0 with the mail-* build packages) — and the
specs run on 1.6.1 from the lock (the floor, 1.5.0, runs in the nightly),
with `@softistx/mail-i18n` 1.3.2 (whose `@softistx/i18n-vue` is ^0.5.1), `@softistx/mail-ui`
1.5.3, `@softistx/mail-config` 1.2.3 and `@softistx/mail-presets` 1.8.4 (whose
`confirm-action` is the step-up's e-mail, `stepUp`, and `confirm-new-email`
the new address's, `changeEmail`; the manifest is format 2, and the presets render the send's run-time `preheader`, so no code rewrites the rendered e-mail), building `mails/` — whose
HTML follows dark mode since `@softistx/mail-ui` 0.4.0, with a dark primary of its
own (`color-primary-dark`) since 0.5.0, a dark muted (`color-muted-dark`,
the sign-in code's box) since 0.6.0, and since 0.7.0 a dark muted text
(`color-muted-foreground-dark`) that the code and every muted text on a
flipping ground follow, so the two are set as a pair, and since 1.0.0 a dark
info (`color-info-dark`), the link under the button, set as a pair with a
darker light `color-info` since no one blue reads 4.5:1 on both cards (the
manifest is still format 1). `@softistx/mail-presets` 1.0.0 added
`recovery-code-used`, whose count the build cannot pluralise: its sentence
is a message no template reads, `recovery-code-used.codes-left`, which
`janus-mail/scripts/codes-left.ts` parses at the build into
`src/generated/codes-left.ts`, and `src/codes-left.ts` formats at send
time — held equal to `@softistx/mail-i18n`'s `createTranslator` by a spec, since
`createTranslator` is build-only here. The `mails/`
text parts have paragraph breaks since `@softistx/mail-config` 0.2.0, and keep
each paragraph on one line since 0.2.1, and each row of `new-sign-in`'s
summary on one line — `Device Firefox on macOS` — since 1.0.2 (specs in
`render.spec.ts` hold both, and allow an address on its own line after its
sentence's colon, which upstream keeps by design),
so `mail/maizzle.config.ts` sets no `plaintext` of its own. Since
`@softistx/mail-presets` 0.3.0 the presets' message keys are kebab-case
(`presets.link-expires`, `verify-email.*`); `@softistx/mail-i18n` 0.4.0 accepts a
camelCase or a kebab-case key, so an override under an old camelCase key is
a key of its own that no preset reads. Measured by hand on `@softistx/mail-i18n`
0.5.0: in both `en` and `fr` it is ignored without an error; in `en` alone the
build refuses it as `missing — en, the fallback locale, has it`;
in `fr` alone as `not a key of en, the fallback locale`. Nothing here
names a key — `mail/locales/*.json` are `{}` — so the move built `mails/` byte
for byte as before. An override added to a catalogue must use the presets'
kebab-case key. The floor, 1.5.0, is tested in CI, step *Run janus-mail on
@softistx/mail 1.5.0* of the nightly `floors` job: the `janus-mail` suite and its
typecheck, rendering the `mails/` this build wrote, on the floor's tarball
from registry.npmjs.org, outside the lock — so every lock bump meets the floor as well as
the latest. The `mails/` build reads the same under every `@softistx/mail` in
the range, and **the build checks that it will**: a renderer reads every
manifest format up to its own, `@softistx/mail` 1.5.0 reads up to format 2, and
`scripts/build-mail.ts` fails unless the manifest's `formatVersion` is
`@softistx/mail-i18n`'s `MANIFEST_FORMAT` and at most `MANIFEST_FORMAT` of `@softistx/mail/renderer` (exported since 1.1.0; the
floor and the devDependency), 1. A new
format from `@softistx/mail-i18n` therefore fails the build here until the peer's
floor rises to an `@softistx/mail` that reads it
(`packages/janus-mail/docs/guide/building.md`).

**Both `mongodb` majors are measured.** The peer is `>=7.0.0 <9`: the lock and
`Newest peers` run driver 8, and the nightly
`Oldest driver` job, which overrides `mongodb` to 7.0.0, is driver 7's run. `@softistx/mongo` below 0.36.0 refuses driver 8, which
its own peer says, so our floor, 0.30.1 (the oldest version
registry.npmjs.org holds), runs in `Oldest driver` too.

**A new `@nxgt/*` or `@softistx/*` release is found by a schedule, not by memory.** A range
admits it the day it is published; the specs meet it only once the lock is
bumped. `bun run nxgt:outdated` (`scripts/check-nxgt-versions.ts`, spec'd in
`scripts/check-nxgt-versions.spec.ts`) lists every `@nxgt/*` and `@softistx/*` (both read from registry.npmjs.org, no token) devDependency
from outside this repository — the mail-* build packages included — whose
locked version is behind its registry's `latest`: exit 0 when all are current, 1 when
something is behind, 2 when the registry did not answer, which is never read
as "current". The `nxgt versions` workflow runs it every Monday and on
`workflow_dispatch`; something behind opens the issue *@nxgt/\* and @softistx/\* devDependencies behind latest*, or updates the one open, and fails the
run, and a later run with nothing behind closes it. The bump is then a pull
request like any other: the devDependency and `bun.lock` in one commit, the
suites that use it run, and the sentences above updated. A lock-bump pull request runs CI on every package
(`bun.lock` selects all), and before it merges it dispatches
`gh workflow run nightly.yml --ref <branch>` and reads the result, **floors
included**, since a new version upstream can break a floor as well as the
pinned servers. A peer floor moves only when the new version forces
it. A lock bump changes nothing published, so its changeset is an empty one
(`---` twice): `changeset status` still asks for one, since a `package.json`
changed.

Not Dependabot, though it has a `bun` ecosystem: its updater reads `bun.lock`
up to `lockfileVersion` 1 — `MAX_SUPPORTED_LOCKFILE_VERSION` in
dependabot-core's `bun/lib/dependabot/bun/bun_package_manager.rb`, with Bun
1.3.14 in its image, checked on 2026-09-27 — and this lock, written by Bun
1.4.2, is version 2. When Dependabot reads version 2, a `.github/dependabot.yml`
limited to `@nxgt/*` and grouped into one pull request can replace the
workflow; its pull requests would still need the `Changeset present` step to
pass.

### The other three declared divergences

Declared here so the review agent does not flag them on every pass.

| Divergence | Reason |
| --- | --- |
| `null`, not `undefined`, for an absence | `@softistx/mongo`'s `findById` answers `undefined`. Here it is `null`, because `undefined` is what a missing property **and** a function with no `return` both produce: a store that forgets to answer would report "not found" by accident. `null` has to be written on purpose |
| Standard Schema, not Zod as a peer | The audience is outside. Accepting Zod *or* Valibot *or* ArkType beats imposing one. Precedent in the parc: `@softistx/httpyz` already validates its responses this way |
| A redefined `CursorPage` | We cannot depend on a package from another repository for four fields. Deliberate duplication, recorded in the table below |

### What *is* taken from nxgt-data, without discussion

- The shape: **public generic form in `types.ts`, a degenericised mirror
  internally, one cast at the boundary** (`drizzle-meilisearch/src/types.ts`,
  `src/context.ts:13`).
- The verb rules: `define*` describes and touches nothing; `get*`/`bind*`
  attach; `connect*` opens; **`create*` assembles with no I/O and is
  synchronous**.
- The error rules: a refusal at **wiring** time is a bare `TypeError`; a refusal
  at **call** time, on a value that could have come from a request, is a class
  with a `code`. One exception, decided for `@softistx/janus/permissions`: an id
  `grant()` or `revoke()` cannot store — notation characters, a NUL, a lone
  surrogate — is a `TypeError`. A grant writes the application's own ids, so a
  bad one is its bug; the reads a request reaches, `can()` and `list()`, answer
  such an id as an absence instead, and never throw on it.
  A second, decided by the owner on 2026-10-10 for the requests in two steps:
  a second `send()` on what one `prepare` answered is a `TypeError`. The
  count `prepare` made pays for one issue, and a call made twice is the
  application's bug, never a value from a request.
  A third: `signOutEverywhere(user, { issuedBefore })` with an `issuedBefore`
  that is no valid `Date` is a `TypeError` at call time. The cut-off is
  the application's own value, read from its records, and a guess would end
  sessions it did not mean to; nothing is revoked.
  A fourth: `invitations.issue` on an instance with several invitation types
  reads the record back once and throws a `TypeError` when the store did not
  keep its `type`. That is an adapter's defect found at call time, never a
  value from a request, and its message carries no value.
  A fifth: the API key calls that need an optional store capability
  (`create` with `scopes` or `bound`, `list` with `bound`, `listBound` and
  `revokeAllBound` need `bound`; `expiring` and `markExpiryNotified` need `expiryNotice`; `updateOwned` and `rotateOwned` need `update`) throw a
  `TypeError` at call time when the adapter lacks it, before anything is
  written, and `expiring({ within })` with a `within` that is no duration is
  one too. The first is the wiring's defect, the second the application's
  own value, never a value from a request, and neither message carries one.
  A sixth, in `@softistx/janus-oauth`'s DPoP (owner decision D8, 2026-11-15):
  `requiredProofJkt` throws a `TypeError` at call time when a stored client
  requires DPoP-bound access tokens (`dpopBoundAccessTokens`) and the server
  has no `dpop` option. The record and the server are the wiring's, never a
  value from a request, and issuing a bearer token would drop the requirement
  silently; the message names no client id.
  A seventh (owner decision D6): `assertBoundStored`
  (`packages/janus-oauth/src/server/dpop/bound-store.ts`) throws a `TypeError`
  at call time when the store read a DPoP-bound access or refresh token back
  without its `jkt`. That is an adapter's defect found at call time, never a
  value from a request, and a silent downgrade to a bearer token is worse;
  the message carries the store's class name and no value.
  An eighth (owner decision D13, RFC 9396 rich authorization requests): the
  store read-back (`packages/janus-oauth/src/server/authorization-details/stored.ts`)
  throws a `TypeError` at call time when a store read a request, a device
  authorization, a grant, an
  access token or a refresh token back without the `authorizationDetails` just
  written, or with a value that is no list of details. A code is not read
  back: the store has no read that leaves it unspent, and the `consumeOAuthCode`
  conformance case (`codes.authorizationDetailsRoundTrip`) pins its round
  trip instead. Like the seventh it is an adapter's defect found at
  call time, never a value from a request: a store that drops the details
  would turn a transaction-scoped grant into a broader one. The message
  carries the store's class name and no value. An adapter's own decode of
  stored details (`packages/janus-oauth-mongo/src/details-field.ts`) is part
  of the exception: a stored value that is not a JSON list of objects is an
  adapter defect and throws a `TypeError`, not a `StoreFailure`.
  A ninth: `social.resolveProvider` answering anything but a provider or `null`
  (`undefined`, a string, an object without `authorizationUrl` and `exchange`)
  is a `TypeError` at call time (`packages/janus/src/auth/social/find-provider.ts`), and so is a resolved provider whose `federatedAmr` is malformed (a method outside RFC 8176, a non-object table).
  The resolver is the application's own code, never a value from a request,
  and a `SOCIAL_PROVIDER_UNKNOWN` would hide its bug as a visitor's mistake.
  A tenth: a `scopeClaims` function (`@softistx/janus-oidc`) answering anything
  but a table of claim-name lists per scope (`undefined`, `null`, an array, a
  number, a scope mapped to a string) is a `TypeError` at call time
  (`packages/janus-oidc/src/claims/scopes.ts`), because the function is the
  application's own code, never a value from a request. The same package's ID
  Token hook throws a `TypeError` when the provider was wired for another issuer
  than the OAuth server's (`src/id-token/hook.ts`), a wiring mistake that would
  otherwise sign a token with the wrong `iss`.
  An eleventh: the `accessTokens.scopes` and `accessTokens.claims` hooks of
  `@softistx/janus-oauth` answering outside their contract (a result that is
  not an array of strings, a scope that was not granted, a reserved claim) is
  a `TypeError` at call time (`packages/janus-oauth/src/server/access-token-scopes.ts`; the reserved-claims check in `packages/janus-oauth/src/jwt/sign.ts`),
  because the hook is the application's own code, never a value from a request.
  A twelfth: `provider.backchannelLogout` (`@softistx/janus-oidc`) throws a
  `TypeError` at call time for a bad request (an empty `subject` or `sid`,
  `clientIds` not a list of ids: `packages/janus-oidc/src/backchannel/logout.ts`),
  and when called without the `backchannelLogout` option or with no signing
  keys for the issuer (no `tokenResponse` hook made, no `keys` in the request;
  `src/create.ts`): the arguments
  are the application's own values, never a value from a request, and a
  wiring mistake has no visitor to answer.
  A thirteenth: the `amr`, `authenticatedAt` and `at` of `signInProven` and
  `sessions.reauthenticate` throw a `TypeError` at call time when invalid
  (`packages/janus/src/auth/sessions/amr.ts`): they are the proof the
  application itself carries, never a value from a request, and the message
  names the shape, never the value.
  A fourteenth: `grants.undoApproval` of `@softistx/janus-oauth` throws a
  `TypeError` at call time for a receipt that is not one, or whose `previous`
  allows more than its `left`, and over a store without the `undo` capability
  (`packages/janus-oauth/src/server/approval-receipt.ts`, `undo-approval.ts`).
  A receipt is kept by the application on the server, never a value from a
  request, and nothing is written; the message names a member, never its value.
  A fifteenth: `revokeSession` of `@softistx/janus-oauth` throws a `TypeError`
  at call time for an empty `sid`, and over a store without the
  `sessionRevocation` capability (`packages/janus-oauth/src/server/revoke-session.ts`).
  The `sid` is the application's own session id, and nothing is written.
- A message reports a **shape and never a value**, names the call the consumer
  wrote, and **never contains a URI** — a connection string holds a password.
- `process.emitWarning` is the only logging channel. A library does not own
  stdout.
- `*.spec.ts` colocated in `src/`; `test/` holds cross-subject helpers only;
  `test/types/` is typechecked and never run.

---

## The inherited invariant, and it is the backbone

`nxgt-ory/packages/ory-sdk/src/errors.ts:14-17`:

> *A caller that maps it to `null` or `false` has turned an outage into a silent
> lockout.*

In an HTTP SDK that invariant lives in one unwrapping function. **In an embedded
core there is no status code, so it moves into the contract of the port** and is
checked mechanically by the conformance suite. That move is the whole reason
`./conformance` is a published entry point rather than a documentation page.

It cost nine routes answering 500 instead of 503 in one consumer app, then six more in another, two days apart. It is not theoretical.

Stated as a rule an implementer can follow:

> **An absence is `null`. A failure throws.** Any method that can legitimately
> find nothing answers `null` (or `false`, or an empty page). Everything else —
> a refused connection, a timeout, a primary stepping down, a bug in the adapter
> — **throws**. Never write `try { … } catch { return null }` in an
> implementation of this port.

---

## No `snake_case`, anywhere

Ory is full of it — `expires_at`, `use_flow_id`, `subject_set`,
`redirect_browser_to`, `authenticator_assurance_level` — because its APIs are
read by clients generated in a dozen languages. Janus is a TypeScript library:
**everything is `camelCase`**, in record fields, in options, in errors, and in
any wire format that comes later.

Held by **Biome's `useNamingConvention`** — not by review, which does not hold
this kind of rule over time. `biome.json` names type properties, type methods,
class properties and class methods explicitly; enabling the rule at all also
brings its default `camelCase` convention for **object literal properties**,
which is how `{ subject_set: … }` is caught in a file that declares no type at
all. That is wider than what is written down, and wanted.

One exemption, in `overrides`: **`**/test/types/**`**. That directory's job is to
hold shapes that must be refused, so a `subject_set` key there is the point of
the line rather than a mistake. It cannot be suppressed locally instead — Biome
requires its suppression comment to be the last comment before the line, and so
does TypeScript's `@ts-expect-error`, and the two cannot both be last.

A second override, **`scripts/close-released-issues*.ts`**, is not ours to
rename: those four files are byte copies of nxgt-core's, and their environment
names (`GH_TOKEN`) are the platform's. *Deliberate duplications* says why.

A third override covers **the OAuth wire keys** in `packages/janus-oauth`
(`access_token`, `error_description`, `redirect_uri`, …): RFC 6749 names them,
and an OAuth client reads them as written. It is limited to the files that
build or read a request or an answer, and their specs. Every record and option
stays `camelCase`.

A fourth override covers **the wire names of `packages/janus-social`**
(`authorization_endpoint`, `code_challenge`, `avatar_url`, …): the OAuth and
OpenID Connect parameters, the metadata and GitHub's answers are read and
written as their specifications spell them. It lists the files that build a
request or read an answer, and their specs. Every option and record stays
`camelCase`.

Two places where the temptation will be strong:

- **Permission tuples.** Zanzibar's words stay — `object`, `relation`,
  `subject` — because each is a single word and they are the terms of the
  domain. Subjects are **typed** (`{ type, id }`, and `{ type, id, relation }`
  for a subject set; decided 2026-09-24), so Keto's `namespace` became `type`,
  the word a user already carries, and `subject_set` has no equivalent to
  misspell. The notation (`record:r1#viewer@team:t1#member`) is Zanzibar's, and
  is not `snake_case`.
- **Emitting a Kratos document** would have required `ory.sh/kratos`'s
  `snake_case` vocabulary. It is not in v1, and if it ever returns it lives in a
  separate package whose job is to speak somebody else's language.

**The error codes are `SCREAMING_SNAKE` and that is not an exception**: they are
data values, not API identifiers — the same shape `code` has in `@softistx/mongo`
and `@softistx/redis`. Every *key* is `camelCase`.

**The mail catalogues are not an exception either**: a message key in
`packages/janus-mail/mail/locales/*.json` is `@softistx/mail-presets`' own name
(`presets.link-expires`, kebab-case since presets 0.3.0), and so is a
template's file name (`verify-email`). They are upstream's names, read by the
Maizzle build, never a field, an option or a wire format of this package —
and JSON, out of Biome's reach.

**SQL identifiers are `snake_case`, and that is the one exception** (decided
2026-09-25, `@softistx/janus-drizzle`). A table or column name is PostgreSQL's
vocabulary, not Janus's: its catalog and `@softistx/drizzle`'s `timestamps()` are
`snake_case`, and a camelCase column must be quoted in every query written by
hand — `"createdAt"` — or PostgreSQL folds it to `createdat`. The names live
only in the `pgTable` definitions' string arguments; the Drizzle keys, and
every record a store answers, are camelCase.

---

## Type safety is measured, not claimed

`nxgt-data/AGENTS.md` carries the only honest way to make this an argument:

> A public method that refuses something must have a `@ts-expect-error` case in
> `test/types/`. Type safety is what the compiler rejects, not what the README
> claims: when this was last measured on `@softistx/mongo`, **seven of twelve
> plausible mistakes still compiled**.

So, from the first commit: **write the list of plausible mistakes, one
`@ts-expect-error` per mistake, and put the count in the README.** A count that
goes down is a visible regression, and a `@ts-expect-error` that stops being
used fails the typecheck instead of passing unnoticed.

**The count is checked, not trusted** (#623): `bun run check:type-counts`
(`scripts/check-type-counts.ts`, run by CI beside `changeset:private`) counts
the `// @ts-expect-error` directive lines under each `packages/*/test/types/`
(a mention of the word in a doc comment is not one) and fails when the total
differs from the number the package README's *Type safety, counted* section
opens with ("Sixty-nine plausible mistakes…"), or when a `test/types/<folder>/`
with a `fixtures.ts` states another ("**Forty-five plausible mistakes, …**").
The README and `fixtures.ts` are the source of truth to edit: write the number
in words, and keep each file's "Cases a–b of the <total>" header on it.

`packages/janus/test/types/refusals.ts` is that list. It also holds the shapes
that **must keep compiling**: a refusal that also refuses the correct call is
not type safety, it is a bug.

What this commits us to in the code:

- Each user type's schema travels through everything: `auth.staff.signIn`
  takes a `username`, and `authenticate` answers a union narrowed by
  `user.type`.
- Refusals land **on the offending key**, by template-literal types intersected
  into the parameter (`config: C & Checked<C>`), because `janus` infers its
  argument and excess-property checks therefore do not fire. Measured pattern:
  `nxgt-data/packages/mongo-kit/src/config/types.ts:46`.
- **A name the user picks from a list goes in a constraint, not only in a
  check.** An editor completes from a type parameter's constraint; a check
  intersected into the parameter refuses the same mistakes and completes
  nothing, since the literal being typed meets it first. `defineModel` types
  `types` as `Ts extends ModelTypesOf<Subjects[number], Ts>`, and
  `src/permissions/completions.model.spec.ts` and
  `completions.questions.spec.ts` ask the language service what it offers —
  measured, like the refusals.
- A login must name a **top-level, required string field** of the schema,
  refused at compile time: `password: { login: 'emial' }` is a type error on
  `login`. So is a schema declaring a field `janus` sets, and a user type named
  like a method.
- A flow a type cannot run is **absent from its type**: a user type with no
  e-mail has no `resetPassword`, rather than one that throws.
- A partially implemented store is a compile error naming the missing method,
  with the runtime check as a net for JavaScript callers.
- Error codes are a union of literals, so a `switch` over them is exhaustive and
  adding a code breaks the compilation of callers that exhaust it.
- **No `any` in the public surface** — `noExplicitAny` is *not* disabled in
  `biome.json`, unlike nxgt-data — and `noUncheckedIndexedAccess` is on.
- **`exactOptionalPropertyTypes` is on** in `packages/janus`. Without it,
  `{ active: undefined }` is a valid `UserPatch`, and a naive adapter writes
  it as an erasure — the Kratos `PUT` trap, arriving through the type system.
  The reference store still treats a key present as `undefined` as absent, for
  JavaScript callers.

---

## Layout

Sixteen packages under `packages/`, all publishable: the core `@softistx/janus`, and
the adapters and integrations that peer it. The core has several entry
points, below.

Two of the fourteen packages that peer the core are the OAuth add-on, whose dependencies run differently
from the rest. `@softistx/janus-oauth` peers `@softistx/janus` and has `@softistx/janus-graphql`
(with `graphql`) as an **optional peer**, needed only by its `/graphql` subpath;
`@softistx/janus-oauth-mongo` peers `@softistx/janus-oauth`, whose `OAuthStore` port it
implements. `@softistx/janus-oauth` also **defines two error classes of its own**,
`OAuthError` (an RFC 6749 refusal, with its `error` code and `error_description`)
and `ClientMetadataError` (why a client metadata document was not used). Neither
extends `JanusError`: a protocol answer is not a flow refusal, and rule 1 of
*The highest packaging risk* bars an adapter or integration from defining a class,
not an add-on with a protocol of its own. `janus-oauth-mongo` throws the core's
`StoreFailure` and defines none. `@softistx/janus-oauth`'s JOSE library, `jose`, is a `dependency` and not a peer: no type or class of it crosses the package's surface, and a consumer has no reason to pick its version (like `oauth4webapi` in `janus-social`, below).

Another is `@softistx/janus-social`, the providers behind social sign-in
(`google`, `github`, `microsoft`, `oidcProvider`, `oauth2Provider`, `oidcConnections`). It peers
`@softistx/janus`, whose `SocialProvider` it implements and whose `SocialError`
it throws, and **defines no exported error class** (an internal `GuardError`,
`packages/janus-social/src/guard-error.ts`, carries the transport guard's refusal
to `classify` in `failure.ts` and never leaves it: what a consumer catches is a
`SocialError`). It declares one more divergence: its
protocol library, **`oauth4webapi`, is a `dependency` and not a peer**. The
package is the only code that speaks OAuth 2.0 and OpenID Connect, no other
package shares that library's types or classes with it, and a consumer has no
reason to pick its version: a peer would only make an application install what
it never imports. Two rules keep it honest. `allowInsecureRequests` is **never
set**, and no option reaches it: the specs run a `Bun.serve` fake and give the
providers a `fetch` that rewrites `https://<host>` to it, so the code under
test sees only `https`. And the ID token's signature is not verified for the
direct code exchange of the presets (OpenID Connect Core §3.1.3.7; oauth4webapi does not
either): the README's *Traps* says so. **OIDC connections (`oidcConnections`) are the exception: they always verify the ID token's signature**, with asymmetric algorithms only, because the issuer is a tenant's and not a provider the application chose. A published entry point is a **public promise**, so a subpath appears in
`exports` only once it exports something a consumer should call.

The fifteenth is `@softistx/janus-passkeys` (published like the others, from its first release `0.1.0`): the WebAuthn verifier, implementing the core's `PasskeyVerifier`. Like `janus-social` it holds its protocol library, `@simplewebauthn/server`, as a `dependency`, and defines no error class: a response that does not verify is a `PasskeyRefusal` answer, never a throw. Its specs run a software authenticator on WebCrypto, no browser; it is shipped as the `/testing` subpath (`src/testing/`), for consumers' tests.

The sixteenth is `@softistx/janus-oidc`, published like the others, from its first release `0.1.0`. It is the OpenID Connect provider on `@softistx/janus-oauth`, which it peers with `@softistx/janus`; `jose` is a `dependency`, as in `janus-oauth`. It defines no error class (a wiring mistake is a `TypeError`, a failure the underlying error). Its specs validate the ID Token with `oauth4webapi`, a devDependency. A fourth family of `snake_case` wire names (the OpenID claims and metadata members) is covered by an override in `packages/janus-oidc/biome.json`, limited to the files that build or read them and their specs.

| Entry point | State |
| --- | --- |
| `.` | **Identities**: `janus()`, the identity stores' port, their reference and the hashers — and the vocabulary shared with permissions: errors, subjects, pagination, time, ids |
| `./permissions` | **Permissions**: `defineModel`, `fromField`, `when`, `permissions()` — `can`, `list`, `grant`, `revoke`, `replace` — the `RelationStore` port and `createMemoryRelations()` |
| `./testing` | **Test helpers**: `totpCode(secret, at?)`, the RFC 6238 code of a base32 secret, for tests that enroll a second factor and confirm with a code |
| `./conformance` | The suites an adapter runs — `describeJanusStores`, `describeRelationStores`, `describeApiKeyStores` — and their reference harnesses. Shipped as product surface, not as a test helper |

The permission *vocabulary* — subjects, the notation, `PermissionDepthError` —
lives at `.`, not `./permissions`, because both modules import it — and because
the equality between a user id and a subject id is the only reason users and
permissions are one package.

**Two sides, each usable alone.** Identities (`.`) and permissions
(`./permissions`) share the vocabulary and the store guard
(`src/stores/guard.ts`), and **neither loads the other's code**:
`src/entries.spec.ts` walks the runtime import graph of each entry point and
fails if `./permissions` reaches `src/auth/`, or `.` reaches
`src/permissions/`. A type-only import loads nothing and is allowed. Something
both sides need goes in a shared directory, never in one side imported by the
other — that is how `guardRelations` left `src/auth/outage.ts`.

**One word per idea.** The documentation, the error messages and the doc
comments use the words defined in `packages/janus/docs/guide/vocabulary.md`
(`## Words`): *side*, *identities*, *permissions*, *user*, *user type*,
*login*, *subject*, *tuple*, *identity stores*, *relation store*, *adapter*, *integration*.
A new idea gets a row there before it gets a second name.

**A package's README is its registry page**, and every package's carries the same
six sections — *Install*, *API*, *Traps*, *Documentation*, *Type safety,
counted*, *Licence* — beside whatever sections of its own it needs (*Usage*,
*Subpaths*, *What the database holds*). *API* is every export a consumer calls;
*Traps* is every mistake that compiles and fails later. Both are on the registry page
because that page is where a consumer looks first.
The detail lives in the package's `docs/` — `guide/`, `troubleshooting.md`,
`roadmap.md` — which *Documentation* links.

The repository skeleton (`build.ts`, `scripts/verify-artifacts.ts`,
`scripts/publish.ts`, the workflows, the tsconfigs) is **copied
from nxgt-data, never shared**, as in nxgt-core, nxgt-http, nxgt-telemetry and
nxgt-di, and nxgt-data's AGENTS.md, in its table of what is kept twice, says
to change every copy when the reason holds for all. `verify-artifacts.ts` is
split into `scripts/artifacts/` in all six repositories, which hold the same
checks apart from nxgt-core's `browser.ts`; where they differ is in *Deliberate
duplications*.

**Imports carry no extension in the sources**: `from './engine'`, not
`'./engine.js'`. Every tsconfig here resolves as a bundler does, and Bun runs
the specs the same way. **What is published resolves under `bundler` and under
`nodenext`** (#1248): Bun writes each `.d.ts` with the `.js` Node's ESM
resolution needs on a relative import, `build.ts` fails on one without it, and
`verify:artifacts` type-checks every subpath from a fresh consumer under both,
with `skipLibCheck` off. A dependency whose own declarations still import
without an extension is named there apart from ours, and does not fail it.

**Generated code goes in a `generated/` folder**, never behind a suffix such as
`.generated.ts` or `.gen.ts`. `@softistx/janus-mail` is the first package that
generates code: `src/generated/mail.ts`, `src/generated/locales.ts`,
`src/generated/codes-left.ts` and `src/generated/system-subjects.ts`, written by its build, and `biome.json`'s `files.includes` has `!**/generated` beside
`!**/dist`. The output is **committed**, so a package type-checks without
running its generator — except `src/generated/inline-mails.ts` (the e-mails as
strings, about 380 KB, gitignored), a declared divergence: too large to commit,
so CI and the release build it before type-checking, and a fresh checkout runs
`bun run build` in `packages/janus-mail` first; CI rebuilds it and diffs `packages/*/src/generated`
against the commit right after the build, so a stale committed copy fails
there. Since `@softistx/mail-i18n` 0.2.0, the header it writes into
`generated/mail.ts` says *never committed: git-ignore it* — its advice to an
application. This repository commits the file anyway, as a declared
divergence: the rule here is the one above, and the header is not edited,
since the file is the generator's. The folder says
what is generated from the tree alone, one path excludes all of it from a
review or a lint, and the file keeps the name its content deserves, so the
import reads `./generated/mail` like any other module.

**`plugins/` is not a package folder.** `plugins/nxgt-janus/` is this
repository's app-facing plugin (below). The repository is not a marketplace: the
softistx/plugins catalogue lists the plugin through a `git-subdir` source. Its
generator and spec are `scripts/plugin-index.ts` and
`scripts/plugin-manifests.spec.ts`; `bun test ./scripts/` runs the spec.

### The plugin for apps: changed in the same pull request

`plugins/nxgt-janus` serves the applications that *use* the packages, not the
work on this repository. It holds the skill `use-nxgt-janus` (the index: which
package for which need, the peers, the contract, the traps), its generated
`references/packages.md`, and the agent `nxgt-janus-upgrade-assistant` (upgrades an app from the
CHANGELOG); the skill's wiring path is the one copy of how to wire janus. An app installs it from the softistx/plugins catalogue
(`/plugin marketplace add softistx/plugins`, then
`/plugin install janus@softistx-plugins`) with autoUpdate; the repository is
public. The plugin has no `version`: it follows
the commits. Its skill and index point at the shipped README and docs and copy
nothing. The index is regenerated with `bun run plugins:index`, and the spec
fails when it is stale.

**The rule: a PR that changes a package's public surface (an API, an export, a
peer, an error or a trap) updates its docs and this plugin in the same PR.**

- The skill **points at the docs the packages ship**
  (`node_modules/@softistx/<pkg>/README.md`, `docs/…`) and never copies them. A
  change to a package or to a page of its `docs/` is followed by
  `bun run plugins:index`, which regenerates `references/packages.md`;
  `scripts/plugin-manifests.spec.ts` fails when it is stale.
- A new package, subpath or peer is a row of the skill's table and peer list; a
  new or changed trap is a line of its Traps section, linked to the README.
- A breaking change is a step the `nxgt-janus-upgrade-assistant` agent can find in the
  package's CHANGELOG and troubleshooting page.
- The plugin names no application and no `@nxgt/*` package, and carries no
  `version` in `plugin.json`.

### Maizzle runs at our build, never at the consumer's

`@softistx/janus-mail` ships e-mails built with Maizzle, and the consumer installs
no Maizzle, no Vue and no Tailwind: they are **devDependencies**, with the
build-only `@softistx/mail-config`, `@softistx/mail-i18n`, `@softistx/mail-ui` and
`@softistx/mail-presets` — and `@formatjs/icu-messageformat-parser`, pinned to
the version `@softistx/mail-i18n` depends on, which parses the codes-left
plural. `@maizzle/framework` and `@maizzle/tailwindcss` are
pinned exact and **direct** — under Bun's isolated install, a Tailwind that is
only another package's dependency fails silently, and the build succeeds with
no styles. The Maizzle project is `packages/janus-mail/mail/`; the package's
`build` runs `scripts/build-mail.ts` (Maizzle, then checks that the manifest's format is one
`@softistx/mail` 1.5.0 reads and that exactly the
twenty e-mails were built, then writes the generated files) before `../../build.ts`. No `postinstall`: nothing
runs in a consumer's install. The run-time side is `@softistx/mail`'s renderer,
a peer. The `maizzle` bin runs on the `node` on the `PATH`, even under
`bun run`, and Maizzle 6.1.7 needs Node `^22.22.3`, `^24.15.0` or `>=26`
(`postcss-merge-longhand` 9 calls `Set.prototype.difference`): under Node 20
the mail build fails, while sending stays on Node 20 or later.

**The built e-mails are inlined in the JavaScript, never found by path.** A
path from `import.meta.url` breaks once an application bundles the package, so
`scripts/build-mail.ts` writes every file of `packages/janus-mail/mails/`
(gitignored, not in `files`) into `src/generated/inline-mails.ts`, which
`src/mails.ts` imports. The first render passes them to `@softistx/mail`'s renderer
as `createMailRenderer({ files })`, from memory. The package's
`bundled.spec.ts` bundles an entry with `bun build` and runs it; the artifact
spec renders from `dist/` alone.

**Installs and publishes both use registry.npmjs.org** (owner, 2026-11-19): the
`@softistx` packages are public there, so the repository has no `bunfig.toml`,
no registry token and no committed `.npmrc`; `bun.lock` names no other
registry. Every package's `publishConfig` names registry.npmjs.org.

**Publishing goes to registry.npmjs.org only** (owner, 2026-11-19), in CI only
(`.github/workflows/publish.yml`: a tag `v*` or `<pkg>@<x.y.z>`, a release or a
manual dispatch; the org secret `NPM_TOKEN`, no `environment:`; the commit must
be on `develop`). `release.yml` only opens the Version PR. **The release
recipe**: merge the Version PR, then from an up-to-date `develop` run
`bunx changeset tag && git push --follow-tags`, then
`gh workflow run publish.yml --ref develop`: GitHub creates no push event when
more than three tags are pushed at once, so the dispatch is what starts the
run. It is idempotent (versions already on npmjs are skipped). Every run of one
commit shares the sha concurrency group, so one publishes and at most one waits:
a newer run replaces the waiting one, which shows as `cancelled` with no job, and
that loses nothing, since each run publishes everything of the commit. Every package's
`publishConfig` is `{ registry: "https://registry.npmjs.org/", access: "public" }`.
`scripts/publish.ts` publishes each unpublished version in dependency order,
asking npmjs and skipping a version it already holds (`scripts/publish-registries.ts`,
spec'd beside it), so a re-run resumes. A publish npmjs refuses because it
already published that exact version is a skip too, not a failure. One it
refuses as staged is a skip only once npmjs shows the version (waited for, 5
minutes at most), and fails the run otherwise. A transient npmjs failure ("Failed to save
packument", a 5xx or 429, a dropped connection) is retried, 3 attempts in all with
waits of 10 s and 30 s, the registry asked again before each retry and once after
the last (`scripts/publish-retry.ts`, mirrored from nxgt-data #461); a 401, 403,
404 or 409 is never retried. Each `bun publish` gets a throwaway
bunfig through `--config` holding `$NPM_TOKEN`, so the publish token is never
written to the repository or `~/.npmrc`. Check each version
after a publish (`npm view @softistx/<pkg>@<v>`). `scripts/publish.ts` never
builds: run `bun run build` first, and a package whose `package.json` points to a
file that is not on disk fails instead of publishing
(`scripts/publish-entry-points.ts`). The install error and its causes are in
`packages/janus/docs/troubleshooting.md`.

**Every job picks its runner from the org variable `CI_RUNNER_LIBS`** (libraries;
applications read `CI_RUNNER_APPS`):
`runs-on: ${{ fromJSON(vars.CI_RUNNER_LIBS || '"ubuntu-latest"') }}`. Unset, jobs
run on GitHub-hosted `ubuntu-latest`. The value is JSON, so one form serves both
kinds of runner (quotes are required, a bare `ubuntu-latest` fails the run): a
string such as `"ubuntu-latest"`, or an array such as
`["self-hosted","Linux","X64","vps"]`. Escalation: GitHub-hosted until the
month's quota is used up (the Team plan includes 3000 minutes; the org used about
9000 in four days), then the vps runner `["self-hosted","Linux","X64","vps"]`; if vps saturates,
the session reports to the owner. The session flips the variable on a
usage alert at 100 %; the owner is warned at 80 %. A job needs nothing from its runner's environment, so Node 24 comes from
`setup-node` and the PostgreSQL the nightly specs use is started by the job
(`.github/actions/postgres`: `docker run` on a free loopback port, removed at
the end), not through `services:`; Docker is the one thing a nightly job needs.
**CI stays light** (owner, 2026-11-05): a pull request runs ONE job, `CI`
(`ci.yml`): Biome, the changeset-name check, build (every package, about 5 s),
the committed-generated-code check, type checking and tests. Type checking
and tests run only the packages the change touches and the workspace packages
that need them, transitively (`scripts/affected.ts --since=origin/<base>`,
spec beside it): a file outside `packages/` that can change any result
(`bun.lock`, root manifests, tsconfigs, `biome.json`, `build.ts`, `.github/`,
`scripts/`), or a path under `packages/` no package owns, selects them all;
docs, changesets and root notes select none. The Redis is compiled (and
cached) only when a selected package starts one. When `janus-drizzle` or
`janus-kit` is selected (all packages count) the job starts PostgreSQL 17 through
`.github/actions/postgres` and passes `JANUS_POSTGRES_URL`; otherwise their
specs run on PGlite. `verify:artifacts`, a guard rail every package
needs, runs in the job whenever at least one package is selected. The scripts' own
specs always run (under a second), and `Changeset present` last. The Bun
install cache is restored and saved by the setup action, keyed on `bun.lock`
(`save-cache: 'false'` for a job that installs outside the lock: newest-peers, floors).

`nightly.yml` (07:23 UTC on `develop`, plus `workflow_dispatch`) takes what the
pull request no longer runs: `full` (every package's tests on PostgreSQL 17,
`janus-drizzle` over node-postgres and postgres.js, and `verify:artifacts`),
`newest-peers`, `floors` and `oldest-driver` (the specs of the four packages
that peer `mongodb`, on 7.0.0 through a root override); a red night opens or
updates the issue *Nightly run failed*. A red nightly run is read, not required. `verify:artifacts`
also runs in `full` and before every publish (`publish.yml`). The check
name stays `CI` (branch protection on `develop`); `Floors` is no longer a PR
check.

### A new package starts private, and the flag is how

Until v0.1 every package here carried **`"private": true`**, and a new package
still starts with it. The `Release` workflow fires on every push to `develop`
and publishes anything whose version is not on the registry — `0.0.0` is not —
so the very first push tried to publish `@softistx/janus@0.0.0` and failed on the
token. The token was not the problem; the missing guard was.

Once a run publishes, its `close-issues` job closes the issues that release
fixed (label `released`, then a "Fixed in <pkg>@<ver>" comment). It runs apart
from the job holding the publish token, with `issues: write` alone, and never
turns the release red (`continue-on-error`).

`scripts/publish.ts` skips a private package. **`scripts/verify-artifacts.ts` does
not** — it globs `packages/*/package.json` regardless of the flag, so the
subpath-loading and one-class-per-entry checks keep running on every push, which
is the whole point of having them from commit 1.

Removing `"private"` is what makes a package publishable. It is a deliberate
commit of its own, with the changeset that versions it, and not something to do
while fixing something else. `@softistx/janus` and `@softistx/janus-mongo` lost it
together, for v0.1, when the repository went public; every package since has
lost it the same way, `@softistx/janus-graphql` last.

**A private package never gets a changeset before that commit.** `changeset
version` would consume it and `publish.ts` skip the package, keeping the
release in version mode (#51 → #53). `bun run changeset:private`
(`scripts/check-changesets.ts`, run by CI) refuses a changeset naming a private
package or one that does not exist, and a changeset whose front matter
changesets cannot read. The check is janus-only for now: nxgt-data, nxgt-http
and nxgt-core hold no private package, so their copies of the skeleton owe
nothing.

---

## The highest packaging risk in the design

`StoreFailure` is thrown by `@softistx/janus-mongo` and tested with `instanceof`
inside `@softistx/janus`. **Two copies of that class and the whole product is wrong
about what an outage is.** Three guard rails, all mandatory from the first
commit:

1. `@softistx/janus` is a **required peer** of every adapter and integration
   (`@softistx/janus-hono`, `@softistx/janus-graphql`), never a dependency, and neither **defines an error
   class** — they throw, and test `instanceof` against, the peer's.
2. The **one-class-per-entry-point scan** that `scripts/verify-artifacts.ts`
   runs (`scripts/artifacts/classes.ts`), plus
   its peer-range checks (a range other than the one the `workspace:` spec
   produces, an exact pin, a package that lists itself).
3. An **`instanceof` probe inside the conformance suite**: the outage case
   throws from the adapter and checks identity against the class imported from
   the core.

That third one is the lesson of the sweep that produced guard rail 2: **the
probe says what breaks, the scan says whether it is present, and both are
needed** — a runtime probe passes happily on inert duplication.

The same holds for the mark `setOf()` puts on a subject set, read by
`@softistx/janus/permissions` on a value made by `@softistx/janus`. It is a
`Symbol.for` property rather than a module-level `WeakSet` for that reason:
two copies of the module still agree on a registered symbol.

`build.ts` shares the module across entry points with `splitting: true`.
Without that flag `Bun.build` inlines a shared module into every entry bundle,
which is the same hazard arriving from the build rather than from the
dependency graph.

---

## Deliberate duplications

The table that exists so a duplication is a decision rather than an accident.

| What | Where | Why not shared |
| --- | --- | --- |
| `CursorPage`, `pageLimit` | `src/pagination/` | Four fields are not worth a dependency on a package from another repository |
| `Clock`, `fixedClock` | `src/time/` | Same, and `fixedClock` is **shipped**, not test-only: a consumer testing session expiry needs it |
| The repository skeleton | root | Copied from nxgt-data. Fourth copy, by the rule above. `scripts/newest-peers.ts` and its spec are byte copies of nxgt-data's, and the `newest-peers` job in `nightly.yml` is nxgt-data's, adapted: it starts PostgreSQL 17, caches mongod and Redis under the `ci` job's keys, and runs `bun install` with `REDISMS_DISABLE_POSTINSTALL`. `scripts/artifacts/` was split here first, and nxgt-data, nxgt-http and nxgt-core now follow it module for module. All four hold the test-code check, the guard that reports an unbuilt package as `no dist/`, and `missingFiles`, whose spec holds that a `files` entry `dis` is not covered by `dist/`. `emit.ts`, the declaration-emit check over `test/declarations/`, comes from a sibling repository (#87); this copy takes the tsc run as a parameter, has `emit.spec.ts`, and compiles with Bun's types (`types: ['bun']`, `typeRoots` at this repository's `node_modules/@types`) where the sibling's #87 had `types: []`, which made a type from `bun` an error type that `skipLibCheck` hid; the sibling takes all three back (#94), and nxgt-http (softistx/nxgt-http#98), nxgt-data (softistx/nxgt-data#146) and nxgt-core (softistx/nxgt-core#173) carry the same module and spec, so the copies are in step. This copy, nxgt-data, nxgt-http (softistx/nxgt-http#97) and two more sibling repositories also hold the undeclared-import check, `imports.ts` with `declarations.ts` and their specs, and `accessProblems` in `manifest.ts`; `imports.ts` skips a bin's `#!` line before Bun's scanner reads it (a sibling repository, #79). The four files are byte copies of nxgt-data's (softistx/nxgt-data#192), including `scanFailure`, which reports a file Bun's scanner cannot read instead of crashing, and the `#!` strip; the only differences are in `manifest.ts` and its spec. nxgt-data's `accessProblems` keeps a `PUBLIC_PACKAGES` list (public on npmjs, registry without a trailing slash, no private `@softistx` dependency) and sends every other package to npm.softistx.com as restricted; here every package is public on npmjs, so `accessProblems` takes no list and requires the registry `https://registry.npmjs.org/` (with the trailing slash) and access `public`, in this copy's bracket style (`manifest['name']`), and the spec uses `@softistx/janus` names throughout. Only nxgt-core has `browser.ts`, for the `browser` export condition, which no package here declares. This copy and nxgt-data read a sibling's version from the workspace; nxgt-http and nxgt-core read it from the packed manifests. `siblings.ts` and its spec are byte copies of nxgt-data's (softistx/nxgt-data#193, #194), which read each source `package.json` for the exact range its `workspace:` spec produces; `manifest.ts`, `manifest.spec.ts` and `verify-artifacts.ts` take the same change in this copy's own style, as do the other repositories'. Outside `scripts/artifacts/`, `check-nxgt-versions.ts` is in nxgt-data and nxgt-core as well, ported from here (nxgt-data #139, nxgt-core #158); nxgt-http has none, since every `@nxgt/*` package it depends on is a workspace sibling. `check-changesets.ts`, `run-on-peer-floor.ts`, `run-in-floor-project.ts`, `scripts/peer-floor/` and `scripts/floor-project/` are this copy's alone. `types.ts`, `resolve-types.ts` and their specs, the check that each `.d.ts` import's types reach a consumer, are byte copies of nxgt-data's (softistx/nxgt-data#195) in all five repositories, with nxgt-data's `imports.ts`, which exports `RUNTIME_FIELDS` and `isRuntime` for it, and a `typesReachConsumer` stage after `importsDeclared` in `verify-artifacts.ts`. `consumer-types.ts`, the type check from a fresh consumer, with its runner `check-published-types.ts`, is this copy's alone. `build.ts` writes the declarations with Bun, as nxgt-data's does (softistx/data#561), and `aotProblems` in `tarball.ts` keeps Bun's `.aot.ts` out of a tarball. A check added to one copy is a check to port to the others |
| The step-up proof — `proveStepUp` and its tolerance | `packages/janus/src/auth/social/step-up-proof.ts`, `packages/janus-social/src/step-up.ts` (`holdsStepUp`) | `@softistx/janus-social` peers `@softistx/janus` for its types and must not import the core's internals; the proof is thirty lines and a security decision, so the preset keeps its own copy for the fixed-value check it has always made (`oidcStepUp`). The core's copy is the one that enforces a flow's request after `exchange`, on the core's clock: acr listed (byte for byte), `authTime` within `maxAge` plus or minus 60 s, no evidence is unmet. Both copies now match: `authTime` within `maxAge` plus or minus 60 s, compared in milliseconds on the clock they are given (`holdsStepUp` on `Date.now()`, the core's on `context.clock`). `withFreshMfa` (`packages/janus-social/src/fresh-mfa.ts`) applies the same idea to the provider's own proof, and is stricter on purpose: its window is [60 s in the future, `maxAge` in the past], with no tolerance on the old side, so a doubtful proof fails safe (the sign-in is challenged). Change one, change both, and their specs together |
| The provider-name pattern — `PROVIDER_NAME` | `packages/janus-social/src/connections/check.ts`, copied from `packages/janus/src/auth/config/resolve-social.ts` | The core does not export it, to avoid a public promise and a higher peer floor for `@softistx/janus-social`. Drift fails closed: the core refuses an invalid name at wiring. Change one, change both, and their specs (`check.spec.ts` holds the boundary ids) |
| The publish skeleton — `scripts/publish.ts` | `scripts/publish.ts` with `scripts/publish-package.ts` and `scripts/publish-registries.ts` | nxgt-http keeps the publish in one file. Here it is split by responsibility: `publish-registries.ts` holds the npmjs registry, the packument check, the manifest's `publishConfig.registry` swap and the signal cleanup, `publish-package.ts` `publishPackage` (what one package does on npmjs), `publish-retry.ts` the retry of a transient failure (mirrored from nxgt-data #461: `scripts/publish/retry.ts` there), `publishInOrder` (a dependent of a failed package is skipped) and the tags, and `publish.ts` the package list, the dependency order and the changesets output. The behaviour is the same (a version already on the registry is skipped, a tag only when the registry newly took it); a change to one is a change to port to the other |
| The released-issue closer — `close-released-issues.ts`, `-lib.ts`, `-git.ts` and their spec | `scripts/`, run by the `close-issues` job of `publish.yml` | Byte copies of softistx/plugins' `plugins/nxgt-base/scripts/issues/release/` (formerly nxgt-core's `plugins/nxgt-issues/scripts/release/`), as in every library repository: a release job cannot install a Claude Code plugin. Re-copy on change, never edit; that is why `biome.json` turns `useNamingConvention` off for them (environment names such as `GH_TOKEN`) and why the spec, over 1,100 lines, is not split here |
| `test/server.ts`, the pinned Redis the specs start, and `test/build-lock.ts`, the lock around its build | `packages/janus-redis/test/`, `packages/janus-kit/test/`, `packages/janus-webhooks-redis/test/` | A test helper in one package cannot be imported by another's specs without a shared test package; three copies of 160 lines are cheaper. The Redis version in them keys the one `.cache/redis`, and `$JANUS_REDIS_VERSION` and `$REDIS_BIN` override it the same way in all three. Byte-identical, and the `ci`, `full` and `floors` jobs key their Redis cache on all three `server.ts` — not on `build-lock.ts`, which changes when the build runs, not what it builds. Change one, change all |
| The Redis script runner and reply reader — `scriptsOver`, `isNoScript`, `runner` and its `Run`, `stamp`, `readerOf`, `unreadable` | `packages/janus-redis/src/{stores,replies}.ts`, `packages/janus-webhooks-redis/src/{evaluate,queue,replies}.ts` | Two adapters of two ports in two packages, and neither may depend on the other; a shared package for 80 lines would be a third to publish. The runner is the same but for its failure's message: `webhookQueue.<method>: the queue could not answer` with `operation` only, where janus-redis says `<slot>.<operation>: the store could not answer` with `slot` too. `runner` takes no `slot` here, and this copy's `Run` takes a lazy `argsOf(operation)` builder where janus-redis's takes an eager `args` array, so a refusal names the operation before any I/O. The reader reads dates the same way — any number but `''` and `NaN` — and a count's digits the same way, with two differences: janus-redis's field `count` answers `0` for an absent field (a token of an earlier version) where this copy fails, and janus-redis's reply `count` takes any number where this copy's `toInserted` requires a safe integer, 0 or more. `unreadable` differs in the same way as the runner. The webhook copy adds `type` and `failure`, and refuses before any I/O what it could not read back. Change one, change both |
| The per-issuer cache — `createIssuerCache` | `packages/janus/src/auth/issuers/cache.ts`, `packages/janus-oauth/src/issuers/cache.ts` | An LRU with an idle limit, about 70 lines. `janus-oauth` peers the core, but exporting the cache from the core would be a published promise for a helper; the two files differ only in the `Clock` import. Change one, change both |
| The pinned transport — an HTTPS request that connects only to the addresses a host check passed, the name kept for TLS and `Host` | `packages/janus-social/src/connections/pinned-fetch.ts` (`pinnedFetch`, softistx/janus#976), `packages/janus-oauth/src/registration/metadata/pinned.ts` (softistx/janus#977) | Two packages that guard two fetches and must not depend on each other; a shared package for about 130 lines would be one more to publish, and exporting the transport from the core would be a published promise for a helper. Both run on `node:https` with a `lookup` that answers the checked addresses, follow no redirect and answer a `Response`. They differ in what surrounds them: the social copy is internal, takes any `fetch` input and compares the socket's remote address before the answer is read; the OAuth copy is behind a public transport option that receives the checked addresses. A fix to how one pins (a runtime that ignores `lookup`, a pooled socket) is made to both |
| The connection metadata cache — `createIssuerCache` | `packages/janus-social/src/connections/issuer-cache.ts`, a third copy after `packages/janus/src/auth/issuers/cache.ts` and `packages/janus-oauth/src/issuers/cache.ts` | Same LRU with an idle limit, but it caches an **async lookup** (single flight, 1 h TTL, 30 s failure cooldown) and takes no version, so it is not the same code. `janus-social` peers the core but must not import its internals, and exporting a cache from the core would be a published promise for a helper. The LRU and idle part is the same in all three copies, so a change to one is made to all three |
| `test/case.ts`, a case as a Redis user of its own prefix, its faults by `ACL SETUSER` | `packages/janus-redis/test/`, adapted in `packages/janus-webhooks-redis/test/` | Same. The adapted copy opens one user per method, since that port's fault fails one method and not the store, and fails the insert half-way by key permissions. Both end with the same `redisPerFile()`, the file's server started and stopped around its cases. A change to how a case opens or fails belongs in both |
| `test/mongo.ts`, the pinned replica set the specs start | `packages/janus-mongo/test/server.ts`, `packages/janus-kit/test/mongo.ts`, `packages/janus-oauth-mongo/test/server.ts` | Same; the mongod version in all three keys the one `.cache/mongodb` |
| The DDL helper, drizzle-kit's `generateMigration` over `defineJanusTables()` | `packages/janus-drizzle/test/db.ts`, `packages/janus-kit/test/postgres.ts` | Same |
| The integrations' reading of `janus()` and of a refusal — `Auth`, `UserOfAuth`, and the fields a client may read from a `JanusError` (`issues`, `minLength`, `attemptsLeft`, `retryAfter`, and its `Retry-After` header) | `packages/janus-hono/src/{session,errors}.ts` (`bodyOf`), `packages/janus-graphql/src/{types,errors}.ts` (`actionable`) | Each is a few lines typed against its framework — Hono's `Env`, GraphQL's `extensions` — and the rule behind the fields is `@softistx/janus`'s: never `reason`, `login` or a cause, except an `INVITATION_INVALID` code's refusal `reason` (`InvitationRefusal`, softistx/janus#855), which only GraphQL carries so far (`extensions.reason`); Hono's `bodyOf` answers `field` alone until a consumer asks. The status table is **not** duplicated: both answer `@softistx/janus`'s `statusOf`, moved there so a third integration does not copy it. A field added to what a client may read belongs in both, except the social flow's `returnTo` and `flowSpent`, which only GraphQL carries: Hono's callback answers those refusals with a 302 and its own `?socialError=` location, so it has no body to put them in, and the `after` field of `INVALID_CURSOR` / `CURSOR_FILTER_MISMATCH`, which only GraphQL carries: Hono exposes no cursor list (the `invitations` list is GraphQL's), so there is no such refusal to answer |
| The characters no object id may hold — `@`, `#`, parentheses — and the empty id; and what no store keeps — a NUL character, a lone surrogate | `packages/janus/src/permissions/input.ts` (`RESERVED`, `idOf`) and `packages/janus/src/stores/storable.ts` (`isStorable`), `packages/janus-graphql/src/directives/permission/enforce.ts` (`UNNAMEABLE`, `isNameable`) | `@softistx/janus/permissions` exports no predicate for either, and a regular expression and a two-term test are not worth a public promise. `can()` refuses the first with a `TypeError` and holds the second for nobody; `@permission` reads ids a client sent, so it answers both `NOT_FOUND` before asking, and never hands them to the application's loader. Change one, change both, or an id the core refuses becomes a 500 |
| The renewed cookie — sent only when `authenticate` answered `renewed`, only to a request that presented the token as the session cookie, never over a `Set-Cookie` of the same name — the reading of the `Cookie` header, and the `report` of a 5xx whose failure is a `process.emitWarning` | `packages/janus-hono/src/session.ts` (`session`) and `src/errors.ts` (`janusErrors`, `reportSafely`), `packages/janus-graphql/src/renewal.ts` (`resendRenewed`, `cookieOf`, `sets`) and `src/report.ts` (`reporting`), `packages/janus/src/auth/sessions/presented-token.ts` (`presentedToken`) | `@softistx/janus` exports no session-cookie reader, and a predicate would be a public promise for a dozen lines; each integration answers through its framework's response — Hono's `c.header`, Yoga's `onResponse`. The GraphQL copy reads the header raw, as `presentedToken` does, since it compares with the token `authenticate` read; Hono's `getCookie` decodes percent escapes, and the two agree because a token is base64url (`packages/janus/src/auth/secrets.ts`). Both guards match `<cookie name>=`. The GraphQL `report` also sees each error once, since a lazy `authenticate` fails several fields with one. Change one, change all |
| Freshness: `now - authenticatedAt >= maxAge` refuses with `StepUpRequiredError` | `packages/janus/src/auth/sessions/fresh.ts` (`assertFresh`), `packages/janus-hono/src/fresh.ts` (`fresh`) | One comparison, repeated so that the Hono middleware's refusal names `fresh()`, the call the consumer wrote, rather than `assertFresh`; a `where` parameter on `assertFresh` would be a public promise for one message. Both refuse **at** `maxAge`, and a spec in each pins that boundary. Change one, change both. A principal that came in by an API key (`via === 'apiKey'`) is refused before any comparison, with `reason: 'apiKey'`, in both (`assertFresh` takes the principal, `fresh()` reads `c.var.principal`): a key is never fresh at any age, and a step-up cannot change that. `@softistx/janus-graphql` calls `assertFresh` rather than copying it: a client reads only the fixed message of the status, so the call named in the logged cause does not matter, and `fresh.fields.spec.ts` pins the boundary there too |
| An avatar's two shapes: `AvatarRecord` (what a store holds) and `UserAvatar` (what `user.avatar` hands the application) | `packages/janus/src/auth/port/types/users.ts`, `src/auth/types/user.ts` | The same two fields today, kept apart on purpose, as a store record is from the user a flow answers (`UserRecord` and `UserBase`): a port field an adapter must round-trip is a promise to implementers, and `user.avatar` one to every application, and either may grow without the other (a store-side checksum, a derived `url`). `janus-graphql` takes the application's side from the peer (`Pick<UserBase, 'id' \| 'avatar'>`) rather than restating it |
| The conformance helpers — `equal`, `ok`, `rejects`, `isOurs`, `describeSuite`, `fromGlobals` | `packages/janus/src/conformance/{assert,describe}.ts`, `packages/janus-webhooks/src/conformance/{assert,describe}.ts`, `packages/janus-oauth/src/conformance/{assert,suite}.ts` | `@softistx/janus/conformance` exports its suites, not its helpers, and a second and third port's suite in another package need them; exporting them would make them a public promise for 150 lines. Both `isOurs` take the error's `name` rather than reading `cls.name`, since `@softistx/janus`'s bundle renames `StoreFailure` to `StoreFailure2`, and their bodies are identical. The copies have no `isNull`: a queue answers no `null`, and the OAuth store's specs compare with `equal`. Change one, change all |

---

## Tests

- `*.spec.ts` colocated in `src/`. `test/` holds cross-subject helpers only.
- **A spec split by behaviour becomes siblings**, `<subject>.<behaviour>.spec.ts`
  next to the module it tests (`engine.keto.spec.ts`,
  `list.pagination.spec.ts`), and each case keeps its describe path and name.
  What they share goes in one `<subject>.fixtures.ts` beside them, which holds
  no test, is imported by specs only and imports no other fixtures file; a
  helper several subjects use, such as `rejection` or janus-webhooks'
  `test/deliveries.ts`, goes in `test/` instead. The build writes
  declarations only for the files the `exports` entries reach, and no entry
  reaches a spec or a fixtures file, so none ships;
  `verify:artifacts` does not count one as a build input, and fails on a
  tarball that ships one. A fixture that
  *ships* is named `fixtures.ts` in its folder, with no dotted prefix, as
  `src/conformance/` does. A split spec's server stays one per file:
  `redisPerFile()` in the Redis adapters' `test/case.ts`, and `mongoPerFile()`
  in `packages/janus-kit/src/mongo/connect.fixtures.ts`, register its
  `beforeAll`/`afterAll` in each spec file that calls them.
- `test/types/` is typechecked by `tsc --noEmit` and **never run**. A list
  split by behaviour becomes a folder, `test/types/<area>/`, one file per
  behaviour and a `fixtures.ts` for what they share
  (`test/types/permissions/`); the numbering of its cases runs across the
  folder.
- In `packages/janus`, a fixtures file under `src/auth/`, `src/permissions/`
  or `src/stores/` is read by the scan in `src/auth/outage.scan.spec.ts`: no
  `catch` and no two-argument `.then` in it.
- MongoDB, in `@softistx/janus-mongo` and `@softistx/janus-kit/mongo`:
  `mongodb-memory-server-core` as a single-node replica set, binary cached in
  `.cache/mongodb`, one server per spec file, a clean database per case —
  dropped between cases, or a new one. Measured in nxgt-data: starting a
  mongod costs ~300 ms warm, dropping a database costs milliseconds.
- Redis, in `@softistx/janus-redis`, `@softistx/janus-webhooks-redis` and
  `@softistx/janus-kit/drizzle`: a real `redis-server` per spec file, started by
  `test/server.ts` through `redis-memory-server`, which compiles the pinned
  version (7.4.1) from source into `.cache/redis/<version>` the first time.
  The root `test` runs the packages in parallel, so up to three suites ask
  for that build at once: `test/build-lock.ts` lets one build while the others
  wait, then find the binary built. `redis-memory-server`'s own lock is not
  enough — it takes a lock older than 110 seconds as stale, and a loaded
  machine builds for longer; a second `make` in the same `extracted/` then
  fails a suite. The lock is the folder `.cache/redis/<version>.building`, holding
  the builder's PID; a lock whose process died is moved aside by `rename`,
  which only one waiter can win, and removed.
  `$JANUS_REDIS_VERSION` compiles another version instead; `$REDIS_BIN` names a
  binary to run and skips the build — a Valkey's `valkey-server` works.
- PostgreSQL: `@softistx/janus-drizzle` runs every case on the server
  `$JANUS_POSTGRES_URL` names, or on PGlite without one. `@softistx/janus-kit`
  runs its drizzle cases on PGlite, and only `connectKit() over a PostgreSQL
  URL` on that server.
- **The floors the READMEs promise are measured, not claimed.** CI's nightly `full` job
  runs everything on PostgreSQL 17 and Redis 7.4.1; its `floors` job, after it (one job at a time), runs only the suites a floor concerns on the oldest version each
  README allows — `@softistx/janus-drizzle` and the kit's PostgreSQL-URL case
  on PostgreSQL 15, the two Redis adapters and the kit's drizzle specs, whose
  Redis is real, on Redis 7.0 (7.0.15), the two Redis adapters on Valkey 7.2
  (Valkey's first line, a built binary from download.valkey.io); the steps
  for the `@softistx/redis`, `@softistx/drizzle` and `@softistx/telemetry` floors run the
  kit's whole suite on that Redis 7.0 and PostgreSQL 15. The library
  peers' floors run there too, through `scripts/run-on-peer-floor.ts`, which
  points the named packages' link to a peer at the floor's tarball, runs a
  command, and puts the links back — never touching `package.json` or
  `bun.lock`. The peer is any lowercase npm name, scoped (`@softistx/mongo`) or
  not (`graphql`) — an old name with capitals, such as `JSONStream`, is
  refused; so is a malformed one, or a version other than an exact one, before
  anything is fetched. It runs `@softistx/mail` 1.5.0 under
  `janus-mail`, `@softistx/redis` 0.14.0 under `janus-redis`, `janus-webhooks-redis`
  and the kit, `@softistx/drizzle` 0.8.0 under `janus-drizzle` and the kit, and
  `@softistx/telemetry` 0.3.0 under `janus-telemetry` and the kit (added when the
  lock moved off those floors, 2026-10-11). `@softistx/mongo` 0.30.1 runs the
  same way in the `Oldest driver` job, under `janus-mongo`, `janus-oauth-mongo`,
  and the mongo specs of the kit and `janus-social`. A lock bump that lifts another
  peer above its floor adds a step here. Locally, the command the step runs, for instance
  `bun scripts/run-on-peer-floor.ts @softistx/mail@1.5.0 janus-mail --
  bash -c 'cd packages/janus-mail && bun test src scripts && bun run typecheck'`;
  a link it refuses as left by an interrupted run is fixed by `bun install`.
  A floor the rest of the workspace also resolves cannot be linked over:
  graphql-yoga and the `@graphql-tools/*` packages resolve graphql 17 from
  Bun's store, so one package's link at 16.9.0 gives its specs two copies of
  graphql. `scripts/run-in-floor-project.ts` runs those instead: it packs the
  package and its `workspace:` siblings, installs them in a scratch project
  (hoisted) with the floors, `--single` ones overridden for every package,
  and everything else the package lists at the version the workspace
  resolves, refuses the install unless it holds exactly one copy of each
  `--single` floor and both the copied sources and the packed package resolve
  every floor, imports the packed package, and runs the command in a copy of
  the package's directory — all but its `node_modules` and `dist/`, with
  the root's `tsconfig.base.json` beside it — then removes the project. It
  runs `@softistx/janus-graphql` on `graphql` 16.9.0, `@envelop/core` 5.0.0,
  `@graphql-tools/utils` 10.0.0 and `graphql-ws` 6.0.0 — an optional peer,
  whose WebSocket specs run there too — one copy of graphql; graphql-yoga keeps
  its own newer `@envelop/core` and `@graphql-tools/utils`, nested. A second step
  runs `@softistx/janus-oauth` (its `/graphql` subpath) on `graphql` 16.9.0, its one
  floor, one copy: `bun scripts/run-in-floor-project.ts janus-oauth
  graphql@16.9.0 --single graphql -- bash -c 'bun test src && bun run typecheck'`. A floor
  outside the package's peer range, or not a peer of it, is refused before
  anything is made. Locally, after `bun run build`, with the scratch space
  under `TMPDIR`: `bun scripts/run-in-floor-project.ts janus-graphql
  graphql@16.9.0 @envelop/core@5.0.0 @graphql-tools/utils@10.0.0
  graphql-ws@6.0.0 --single graphql -- bash -c 'bun test src && bun run
  typecheck'`.
  A README that states a new floor adds it to that job; a
  floor that fails there means the README is wrong, and the owner decides what
  it promises instead; it is never made green by testing a newer version.
  Locally: `JANUS_REDIS_VERSION=7.0.15 bun test src` where 7.0.15 compiles —
  its bundled jemalloc fails with GCC 16, and then `REDIS_BIN` names a 7.0
  `redis-server` instead, such as the one in the `redis:7.0.15` image
  (`docker cp <container>:/usr/local/bin/redis-server …`);
  `REDIS_BIN=<valkey-server>` for Valkey.
- **CI's nightly `Newest peers` job tests the other end of every peer range.** The
  `ci` and `full` jobs run the lockfile, and the `floors` job runs the floors. This one,
  in parallel, runs `scripts/newest-peers.ts` — a byte copy of nxgt-data's —
  which rewrites every manifest that installs a peer to the newest end of its
  range (`@nxgt/*` `>=<floor> <1`, `mongodb`, `drizzle-orm`, `zod`, `hono`,
  `graphql` `^17.0.0`, `@envelop/core`, `@graphql-tools/utils`, `graphql-ws`,
  `typescript` `^6.0.3 || ^7.0.0`, the last alternative, so 7), deletes `bun.lock`, installs, then builds,
  typechecks, tests (PostgreSQL 17 through `.github/actions/postgres`, a `docker run`, the mongod and Redis caches
  under the `full` job's keys) and verifies the artifacts. Run on 2026-10-06 it
  resolved `@softistx/redis` 0.7.0, `@softistx/mongo` 0.19.1, `@softistx/drizzle` 0.6.3,
  `@softistx/telemetry` 0.2.2, `@softistx/mail` 1.0.1, `mongodb` 7.7.0, `drizzle-orm`
  1.0.0-rc.5, `hono` 4.13.13, `graphql` 17.0.2, `zod` 4.6.5 and TypeScript
  6.0.3, and passed. Run by hand again on 2026-10-10, once the `typescript` peer took 7 in, it resolved TypeScript 7.0.2 and passed build, typecheck (`test/types` and its `@ts-expect-error` cases included), the `@softistx/janus` specs and `verify:artifacts`. TypeScript 7 ships no JS compiler API, so the two files that ask the language service for completions, `janus/src/permissions/completions.model.spec.ts` and `completions.fixtures.ts`, import TypeScript 6 through an alias devDependency, `typescript-6` (`npm:typescript@~6.0.3`), which the script leaves alone: `tsc` stays the peer's. Nothing a package ships evaluates TypeScript; the peer is for the type-level API. It leaves out Biome, the changeset checks, the
  committed-generated-code check and the two extra PostgreSQL runs
  (node-postgres, postgres.js, PGlite), which depend on the code and not on
  the peers. It is informational, not a required check: an upstream release
  can turn it red with no change here. Run the script on a throwaway checkout,
  never commit what it writes. The first run on a cold machine can fail the
  janus-mongo specs on their 5 s timeouts while mongod downloads; run it again.
- **Settle an expected rejection where it is created**, with `.then(ok, ko)`. A
  rejection awaited too late is counted unhandled by Bun and fails the test with
  the very error it was checking — *a loaded CI runner fails where an idle
  laptop passes*.

## Verifying

```sh
REDISMS_DISABLE_POSTINSTALL=1 bun install   # see below
bun run fix          # biome, and the naming convention that holds the casing rule
bun run build        # before typecheck: siblings resolve through their dist/
bun run typecheck    # includes test/types/, which is the type-safety measurement
bun run test
bun run verify:artifacts   # on the tarball actually packed
bun run changeset:private  # no changeset names a private or unknown package
```

**`build` comes before `typecheck`.** Every package's `exports` points at
`./dist/*`, so a package that imports a sibling — every adapter imports
`@softistx/janus` — reads the sibling's *emitted declarations*. In a fresh checkout
there are none: measured on 2026-09-27, `bun run typecheck` with no `dist/`
fails in eight packages of nine, 322 errors starting with `TS2307: Cannot find
module '@softistx/janus'`. A working tree with a stale `dist/` hides this, and
`ci.yml` builds first for the same reason. Pointing `paths` at the sibling's
sources would make it pass unbuilt, and would stop measuring what a consumer
compiles against — the declarations — so the order stays instead.

**`typecheck` runs Bun's own `bun check`, not `tsc`** (owner rule, 2026-11-05).
It reports the same errors as `tsc` on every project here, `TS2578` for an
unused `@ts-expect-error` included, in about a tenth of the time, and emits
nothing. The declarations come from `build.ts`: `Bun.build({ dts: true })`
(#1248), with the same built-in TypeScript, so PR CI, local runs and the build
agree. The repository's `typescript` (7.1.x) runs `bun run typecheck:tsc`
(`tsc --noEmit` in every package and in `scripts/`) and the consumer checks of
`verify:artifacts`. Bun writes no declaration map, and its experimental
`.aot.ts` outputs are removed from `dist/`. TypeScript 6, the oldest a
consumer may use, is covered on the sources by `bun check`: the floor job
carries the lock's `typescript`, so 7, and the `typescript-6` alias in
`packages/janus` only feeds the two specs that need the compiler API.
`typescript` stays a devDependency for editors and
tsconfig. `janus-mail`'s `vue-tsc` devDependency is never run; it would need
TypeScript 6, because Volar needs the JS API that TypeScript 7 lacks. At the root,
`bun check` would run a `check` script instead of the built-in, so Biome's
script is named `fix` (`bun run fix`).

**`bun run lint` is Biome's rules and `lint:promises`**, Bun's
`no-floating-promises` over every file but the compile-only `test/types/`; CI
runs it after the build, since siblings' types come from their `dist/`.

**`bun.lock` is committed, and CI installs with `bun i --frozen-lockfile`**,
which fails rather than rewrite a lockfile that disagrees with the manifests.
So a change to a `package.json` lands with the `bun.lock` that `bun install`
wrote for it, in the same commit. Bun is pinned — `packageManager: bun@1.5.0`,
and the same version in `.github/actions/setup` — because the lockfile's format
is Bun's. `changeset:version` runs `bun install --lockfile-only` after the bump
for a reason of its own: `workspace:^` is published as the version read from
`bun.lock`, and a stale one publishes a range that is not the one the spec produces,
which `verify:artifacts` refuses — even one stale within a minor, which still
satisfies the range and would let a consumer keep the older sibling.

**The sibling check is an exact sibling range: each packed sibling range must be exactly what its `workspace:` spec produces beside the sibling's version in the workspace (`workspace:^` → `^<version>`, `workspace:~` → `~<version>`, `workspace:*` → `<version>`), and a `workspace:` left in a packed field is refused. `siblings.ts` reads each source `package.json` for the spec. It is exact rather than `Bun.semver.satisfies`: a lock stale within one minor packs `^0.19.0` beside 0.19.1, which satisfies it and lets a consumer keep 0.19.0, and `satisfies` answers `true` for `garbage!!`, `latest` and `''`. A sibling written as a plain range still has to let in the version beside it.**

**`REDISMS_DISABLE_POSTINSTALL=1` skips a Redis nothing uses.**
`redis-memory-server` is on Bun's default trusted list, so its postinstall runs
and compiles the latest Redis from source into `node_modules/.cache` — minutes
of CPU, measured at 227 s against 31 s for a cold install. The specs never run
that binary: `test/server.ts` builds the pinned one into `.cache/redis` on
first use. The setup action sets the variable; a plain `bun install` still
works, only slower.

`verify:artifacts` is the one that matters most here: it loads **every**
declared subpath and proves `JanusError` is defined once. That is the check that
catches `splitting: false`, and it runs from the first commit. Its stages, in
order, stopping at the first that fails: a missing `dist/`, or one older than
its `src/`; then
the packed tarballs, whose problems are reported together — a license other
than MIT or no `LICENSE`, a `files` entry the tarball does not hold, **test
code** (a `*.spec.*`, a `*.test.*`, a snapshot or a `<subject>.fixtures.*`,
named as `<package>: the tarball ships test code: dist/x.fixtures.d.ts`), an
`.aot.ts` of Bun's, a
`link:`, `file:` or unresolved `workspace:` a consumer installs, a package that lists itself, a sibling
pinned exactly or a range other than the one its spec produces, a required peer on no
registry, and a package whose `publishConfig` is not `{ registry:
"https://registry.npmjs.org/", access: "public" }`; then an install that fails, a subpath that does not load, a class
defined twice, an import in a built file that the manifest does not declare,
an import whose types do not reach a consumer, and a bin that does not run. The import check reads each package's built `.js`
through Bun's own scanner and its `.d.ts` through `declarations.ts` (a
declaration file's imports are type-only, which Bun's scanner drops), and
fails `<package>: dist/<file> imports "<specifier>"` for a package named in
none of `dependencies`, `peerDependencies` and `optionalDependencies`: the
install holds every sibling side by side, so an import of one a package lists
only as a devDependency would load there and fail for a consumer who installs
that package alone. Only literal specifiers are read, and a bin's `#!` line is
skipped first, since the scanner refuses it. A file it cannot scan fails with
`<package>: <file> could not be scanned: <message>`. A `fixtures.*` with no dotted
prefix, as in `conformance/`, ships on purpose and passes.

An install that exits 0 but leaves a package without a `package.json` naming
it is installed again once, with a cache of its own in the work directory,
after a warning: Bun keys a local tarball in its global cache by the tarball's
hash, so a cache entry cut short (the self-hosted runner rebooted mid-install
on 2026-11-06 and left empty `package.json` files) broke every later run of
the packages that had not changed, until `bun pm cache rm`.

Then it reads each `.d.ts` import's types (`types.ts`, with `resolve-types.ts`): every package a built declaration file names must resolve types for a consumer, either its own or an `@types` package (`@scope/x` → `@types/scope__x`) in `dependencies`, `peerDependencies` or `optionalDependencies`, found in the install by Node's lookup (`<package>: dist/<file> imports "<specifier>", which ships no types, and @types/<name> is not declared`). Its own types are read for the import's subpath, close to how tsc under `bundler`, Bun's resolution, reads them, not by tsc itself: with `exports`, only that subpath's entry counts (the exact key, then the longest `*` pattern, the longer key at a tie), and in it only the conditions tsc matches there (`import`, `types`, `types@…` and `default`, in order, stopping at a `null`), never `node`, which only `node16` adds, nor `require` or `browser`. A target passes as a declaration file or TypeScript source that is there, or with a declaration file beside it (`.d.mts` beside `.mjs`). yargs 18 types `./browser` alone, so `yargs` itself fails. Without `exports`, `types`, `typings`, `main` or an `index.d.ts`, an extensionless path read as `<path>.d.ts` or `<path>/index.d.ts`; a `typesVersions` there counts as typed unresolved, since its ranges match the consumer's TypeScript. An `@types` left in `devDependencies` passes everything else, since the workspace installs it, and gives a consumer TS7016, or a silent `any` under `skipLibCheck`: nxgt-core's `@nxgt/shared` shipped that with `nodemailer` (softistx/nxgt-core#194). The runtime's own (`bun`, `bun:*`, Node's built-ins, `/// <reference types="node" />`) is exempt: every package here targets Bun and lists `@types/bun` as a devDependency only, as in all five repositories, so the consumer's own `@types/bun` or `@types/node` supplies them, and an `@types/node` dependency would pin one on every consumer. A package the install does not hold (an optional peer on no registry) is printed as `skip`, not failed. Like `imports.ts`, it reads `.d.ts` files only, not a `.d.mts` or `.d.cts` a build emits.

Then it emits the declarations of each package's `test/declarations/*.ts`
against the install, under a consumer's strict settings with this
repository's `@types/bun` (`emit.ts`, from a sibling repository, #87). An exported value whose inferred type holds a type the
entry does not export fails there with TS2883 ("cannot be named without a
reference to …"), and nowhere else: inside the workspace a package resolves
to its own folder through a symlink, so tsc names the type by a relative
path, even with the declaration build on. The probe installs `typescript` at the root's `devDependencies` range
(`workspaceTypeScript` in `install.ts`, ported from nxgt-core), so the emit
runs TypeScript 7 in the `ci` job (when packages are selected), the `full` job and publish.yml, and in "Newest peers", whose rewrite to `^7.0.0` no longer changes it; the install prints `typescript <version>`. `janus-hono`'s fixture is an app
made of every middleware — `session`, `provide`, `fresh`, `permission` with
`byParam`, `sendSession`, `signOut`, `deviceOf`, `janusErrors` — and the same
routes through `bindJanus`, `j.provide()` included. A middleware or builder whose type ends up in an
app's gets a case there. The folder is typechecked with its package and
never built or shipped.

Last, it type-checks every subpath from a second consumer of its own
(`consumer-types.ts`), installed with `@types/bun` outside the workspace,
under `nodenext` and under `bundler`, `skipLibCheck` off: any error in a file
of ours fails. An error in a dependency's declarations is printed under its
name and passes, as does a member missing from a dependency whose
extensionless re-exports hide it under `nodenext` (at #1248, `@softistx/mail`
and `@softistx/telemetry`; `drizzle-orm`'s own declarations fail under both).
After a release, `bun run check:published-types [name@version …]` runs the
same check on what npm serves.

`scripts/verify-artifacts.ts` only runs those stages; each lives in
`scripts/artifacts/`, one module per responsibility, with a spec beside each
pure one (`packages.ts` reads the workspace, `tarball.ts` a tarball's entries,
`manifest.ts` its dependency fields, `siblings.ts` its sibling ranges against the workspace's `workspace:` specs, `registry.ts` asks npm, then `stale.ts`,
`classes.ts`, `install.ts`, `load.ts`, `imports.ts` with `declarations.ts`, `types.ts` with `resolve-types.ts`, `emit.ts`, `consumer-types.ts`). The split was made here to keep every
file under 250 lines, and the three other copies have since followed it; the
skeleton's row in *Deliberate duplications* says where they still differ.

The scripts have specs of their own, run by the root `test` through
`bun test ./scripts/`. The leading `./` matters: a bare
`bun test scripts` is a substring filter, and on 2026-09-28 it ran 166 tests
across 23 files, `janus-mail`'s two `scripts/*.spec.ts` included a second time.
`scripts/artifacts/*.spec.ts` covers the pure checks. Among them is the
one-class-per-entry scan, proven against a real `Bun.build` both with and
without `splitting`. `scripts/publish.spec.ts` covers the publish order and the skipping of a
`private` package; `scripts/publish-package.spec.ts` covers `publishPackage`
(npmjs refusing, the version already there), the tag rules, a
registry that cannot be asked and the skipping of a dependent of a failed
package; the `scripts/publish-registries.*.spec.ts` files cover the registries'
answers, the manifest swap and its restore with the signal cleanup, and
the throwaway bunfig, one file per behaviour around a shared
`publish-registries.fixtures.ts`. The first run of those specs found that
`newestMtime` threw `ENOENT` on a missing `dist/`, where it should have
reported the package as unbuilt. `scripts/check-changesets.spec.ts` covers the
changeset check — read with `@changesets/parse`, the parser `changeset version`
uses, so a shape it accepts is never let through unread.
`scripts/check-nxgt-versions.spec.ts` covers which devDependencies are
tracked, what counts as behind, a registry that fails or answers no version,
and the reading of this repository's own
`bun.lock`. `scripts/peer-floor/*.spec.ts` cover the floor script's argument
parsing, the tarball's integrity check and the floor's own ranges against the
peers staged beside it, and `*.unscoped.spec.ts` beside them an unscoped name:
the names parsing accepts and the malformed ones it refuses, the registry
document and tarball the download asks for, and a tarball it refuses for its
integrity. `scripts/run-on-peer-floor.spec.ts` runs it on a scratch store laid
out as Bun's isolated install (`run-on-peer-floor.fixtures.ts`), and holds
that the links and the temporary directory are put back after a success, a
failed stage, a failed download and a SIGTERM, and that a stale link is
refused; `run-on-peer-floor.unscoped.spec.ts` runs the same store with an
unscoped peer, whose locked copy sits beside its siblings rather than under a
scope and is not linked over the floor, and holds that a success and a failed
stage put everything back and that a missing unscoped link is refused.
`scripts/floor-project/*.spec.ts` cover the scratch project's argument
parsing (`--single` on a name that is no floor, a floor named twice, a
package that is not one directory), its manifest — what is packed, what is
carried at the workspace's version, a floor outside the peer range or not a
peer — the copies a hoisted tree holds and what a directory resolves, and
the copy of the package and the versions carried from the workspace, a name
that does not resolve refused with *run bun install*;
`scripts/run-in-floor-project.spec.ts` runs it on a scratch workspace
(`run-in-floor-project.fixtures.ts`) with the pack and the install stubbed,
and holds that the command runs in the copy on the floor and the project is
removed after a success, a second copy of a `--single` floor, a packed
package resolving another version, a packed package that does not load and
a SIGTERM. Both floor scripts forward SIGINT and SIGTERM through
`scripts/peer-floor/forward.ts`, whose spec holds that a signal arriving
before the command answers `128 + <signal>` without running it.

---

## Commits and merges

**A commit's subject follows Conventional Commits**, as `~/.claude/CLAUDE.md`
"Commits" sets it: `type(scope)!: description`, the description starting with a
lowercase letter. What is this repository's own:

- **The scope is the package's directory name**, without `@nxgt/`:
  `fix(janus-webhooks): …`, or `docs(janus, janus-telemetry): …` for two. It
  names the package whose changelog the change belongs to. The early
  `feat(permissions)` commits named a module, not a package; that is not
  repeated.
- **No scope** for a change to the repository rather than to one package:
  `ci:` for the workflows and the setup action, `chore:` for the skeleton, the
  changeset scripts and a package made publishable, `docs:` for this file and
  for documentation across packages. `build` is build configuration:
  tsconfig, bundler, packaging.
- **A `!` after the scope** marks a breaking change:
  `feat(janus-drizzle)!: unprefixed tables, …`.
- **An identifier keeps its case** at the start of the description:
  `fix(janus-hono): bindJanus binds what permission() takes`. The description
  has no final period.
- **The body says why, and what was measured.**
- **History before 2026-10-23 used capitalised summaries**
  (`fix(janus): Name the subject's type, …`); a review does not flag those
  commits.

**A pull request is merged with a merge commit** (`Merge pull request #N from
…`), never squashed or rebased, and a branch behind `develop` is brought up to
date by merging `develop` into it. Each commit then reaches `develop` with its
own subject, so its own scope, and the merge commit records which pull request
carried it.
