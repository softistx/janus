# Layout, entry points and READMEs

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
The highest packaging risk (`packaging-risk.md`) bars an adapter or integration from defining a class,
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
nxgt-di, and nxgt-data's `docs/agents/duplication.md`, in its table of what is kept twice, says
to change every copy when the reason holds for all. `verify-artifacts.ts` is
split into `scripts/artifacts/` in all six repositories, which hold the same
checks apart from nxgt-core's `browser.ts`; where they differ is in *Deliberate
duplications*.
