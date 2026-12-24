# @softistx/janus — documentation

The [README](../README.md) shows that it works; these pages show how, one area
at a time, with an example for every option.

Janus has two sides, each usable alone — see
[Three ways to use it](../README.md#three-ways-to-use-it) — and the words
below are defined once, in [Words](guide/vocabulary.md#words).

### Identities — `janus()`

| Page | Read it when |
| --- | --- |
| [Users](guide/users.md) | You are wiring `janus()`, declaring one or several user types, or calling `create`, `update`, `list`, `delete` — or finding a user by e-mail on a type with no password (`findByEmail`), or finding or creating one in a single call (`findOrCreate`), or ending every code and link e-mailed to an address (`revokeEmailSignIns`) |
| [Sessions](guide/sessions.md) | You need to know who a request belongs to, set or clear the cookie, renew, sign out, or test expiry — or sign in a user your application proved itself, such as on accepting an invitation (`signInProven`) |
| [E-mail verification, password reset and changing an e-mail](guide/email-flows.md) | You are sending a verification, reset or e-mail-change link (`changeEmail`), and handling what comes back — or proving an address on your own proof, such as an invitation (`verifyEmail.proveFirst`) — and how requests that send e-mail are throttled per address or user |
| [Signing in with an e-mailed link](guide/magic-link.md) | You are signing users in with a link sent by e-mail — a magic link: the page that confirms it from a `POST` so mail scanners spend nothing, the lifetime, the errors, and what ends a link |
| [Signing in with an e-mailed code](guide/sign-in-code.md) | You are signing users in with a six-digit code sent by e-mail — with no password, or beside one: requesting it without telling who exists, keeping the challenge, the attempts and the errors |
| [Signing in with a code sent to a phone](guide/phone-code.md) | You are signing users in with a six-digit code your application sends by SMS or another channel: opting a type in with `phone`, E.164 numbers, requesting a code without telling who exists, signing a number up on its first code, the phone proof, the e-mail fallback, the throttle and the errors |
| [The second factor](guide/second-factor.md) | You are turning on TOTP codes: making and rotating the sealing keys, the QR code, `signIn`'s `status`, confirming a challenge, recovery codes for a lost phone, disabling — and sealing your own secrets at rest with `sealerFor` |
| [Signed tokens](guide/signed-tokens.md) | You hand out a link that must expire and cannot be forged, and want to check it without a store: `signToken`, `verifyToken`, purposes, key rotation, what the token does not hide |
| [Merging two accounts](guide/account-merge.md) | You moved users between janus instances and copy one user's password, authenticator, passkeys and social links onto the account of the other instance with `copyCredentials`: what is copied, the recovery codes that are reset, the order, re-running, and the refusals |
| [Passkeys](guide/passkeys.md) | A user registers a passkey and answers with it, as a second factor beside TOTP or, with `firstFactor`, to sign in with no password (`signInOptions`, `signIn`): wiring `passkeys` (`rpId`, `origins`, the verifier), the two-step registration, `list`, `rename` and `remove`, freshness, `methods` and `passkeyOptions` on the sign-in challenge, `confirmPasskey`, a step-up `via: 'passkey'`, the counter rule, the errors, and a test with a fake verifier |
| [Step-up](guide/step-up.md) | A sensitive action — changing the e-mail, disabling the second factor, deleting the account — should ask a signed-in user to prove again who they are: `assertFresh`, `stepUp.request` and `confirm`, by e-mailed code, by their app or by a passkey |
| [Invitations](guide/invitations.md) | Inviting somebody into an organization: wiring `invitations`, `issue`, `resend`, `revoke`, `list`, `preview` and `accept`, the e-mail link, what `accept` does for a new, an unproved and a proved address, and the traps |
| [Migrating invitations](guide/migrating-invitations.md) | Importing an older system's invitation history with `importHistory`: the field mapping, which fields are Janus user ids, the dry run, re-running, and what keeps the history in MongoDB and Drizzle |
| [API keys](guide/api-keys.md) | Users create personal keys for their scripts: wiring `apiKeys`, the prefix and lifetimes, creating one behind a fresh proof (`create`), the limit, `get`, `list` (with its `bound` filter), `revoke` and `revokeAll`, and what ends a key |
| [Devices](guide/devices.md) | You want to tell a user their account was signed in from a new device: wiring `devices`, the `device` each sign-in takes, the device cookie, the second factor, the notice by e-mail, rotating the keys and forgetting devices |
| [User events](guide/events.md) | You want to hear when a user is created, verifies their e-mail, resets or changes their password, changes their e-mail, turns the second factor on or off, uses a recovery code, adds or removes a passkey, signs in from a new device, links or unlinks a social account or is deleted — to queue it, sync it, or send it as a webhook |
| [Social sign-in](guide/social.md) | Users sign in, sign up or link accounts through an external provider (Google, GitHub, …): the flow and its cookie, every case `social.complete` decides, linking and unlinking behind a fresh session, `returnTo`, writing your own `SocialProvider`, and a test with a fake one |
| [Account avatars](guide/avatars.md) | Accounts have an avatar: the upload and remove routes, the proxy route that streams it behind your session, who may see its image (`viewAvatar` through an organization's members), and what fails in what order |
| [Password hashing](guide/passwords.md) | You are choosing a hasher, raising its cost, moving to argon2id, or importing hashes from another system — or how `signIn` and `changePassword` throttle password guessing per login, and what you still limit per client |
| [Several issuers](guide/issuers.md) | One process serves several tenants, each with its own `janus()` instance: `createJanusIssuers` resolves the request's issuer, builds its instance once, rebuilds it on a new version, keeps a bounded cache, and `evict` |

### Permissions — `@softistx/janus/permissions`

| Page | Read it when |
| --- | --- |
| [Permissions](guide/permissions.md) | You are modelling access with `defineModel`, `fromField` and `when`, and calling `can`, `list`, `grant`, `revoke`, `replace` |

### Shared by both sides

| Page | Read it when |
| --- | --- |
| [The shared vocabulary](guide/vocabulary.md) | You want the words the documentation uses, or subjects and the tuple notation, ids, cursors, durations, `fixedClock` or the `background` runner (fire-and-forget work with `settled()`) |
| [Errors](guide/errors.md) | You are turning what the package throws into a status code, and want every code and what it carries |
| [Writing an adapter](guide/adapters.md) | You are implementing the identity stores or the relation store for your database, upgrading one for `countAttempt`, `spendUserTokens`, the second factor and a new token kind, adding the optional `socialLinks` and `passkeys` slots, or running the conformance suites |
| [Troubleshooting](troubleshooting.md) | You have an error message and want its cause and its fix |
| [Roadmap](roadmap.md) | You want to know what is coming, what shipped, and what is deliberately not planned |
