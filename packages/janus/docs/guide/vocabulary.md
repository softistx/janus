# The shared vocabulary

This page defines the words the documentation uses, then the small pieces
`@softistx/janus` exports for both sides: subjects and the tuple notation, ids,
pagination, durations, clocks and the background runner. All of it is imported from `@softistx/janus`.

```ts
import { formatTuple, mintId, parseDuration, subjectOf } from '@softistx/janus';

const user = { type: 'staff', id: mintId(), username: 'grace' };

subjectOf(user); // { type: 'staff', id: '…' }: the user IS the subject
formatTuple({
	object: { type: 'record', id: 'r1' },
	relation: 'teams',
	subject: { type: 'team', id: 't1' },
}); // 'record:r1#teams@team:t1'
parseDuration('8h', 'session.lifespan'); // 28800000
```

## Words

One word per idea, the same in the README, these guides, the error messages
and the source. The **Not** column lists the words it replaces, so a search for
either finds this row.

### The two sides

| Word | Means | Not |
| --- | --- | --- |
| **side** | One of the two things Janus does, each usable alone: identities or permissions | "half", "module" |
| **identities** | The side that answers *who is this?* — users, logins, passwords, sessions, one-time tokens. `janus()`, from `@softistx/janus` | "auth", "authentication", in prose; `auth` is only the variable name in examples |
| **permissions** | The side that answers *may they?* — a model, the tuples stored against it, `can`, `list`, `grant`, `revoke`, `replace`. `@softistx/janus/permissions` | "authorization", "access control", "ACL" |

### Identities

| Word | Means | Not |
| --- | --- | --- |
| **user** | One stored person or machine, of one user type | "account" — kept only in *account takeover* and *account enumeration*, the names of those attacks |
| **user type** | A kind of user with its own schema and login: `staff`, `patient`. Wired to permissions, its name is a subject type — and may also be an object type, whose users are then objects too | "role": a role is a relation in the model |
| **schema** | A user type's Standard Schema: the fields a user carries | the model |
| **login** | The value a user signs in with: an e-mail, a username. **sign in** is the verb, **sign-in** the noun | "identifier" |
| **credential** | What a caller presents to prove who they are: a login and a password at sign-in (`CredentialError`, `CREDENTIALS_INVALID`), or a token on a request — always written *session credential* | |
| **password policy** | The rules a new password must meet: `minLength`, `normalize` | the model |
| **session** | A signed-in period, carried by a **session token** | |
| **lapsed**, **revoked**, **renewed** | A session past its `expiresAt` or its `session.absolute` cap; one ended by a sign-out, a password reset, or the first proof of an e-mail by a code, a link or `verifyEmail.proveFirst`; one whose `expiresAt` moved in passing (`renewAfter`) | "expired" — kept for `TOKEN_EXPIRED`, a one-time token |
| **anonymous** | A request that presents no session credential, or one that authenticates nobody: `authenticate` answers `null` | "unauthenticated", "guest", "logged out" |
| **API key** | A personal credential a user creates for their own scripts, which acts as that user: `${prefix}${id}_${secret}`, shown once and stored as a hash, with an expiry chosen among `apiKeys.lifetimes`. Accepted only where `authenticate(request, { apiKey: true })` asks. See [API keys](api-keys.md) | "token" alone (a session has a *session token*, a one-time token is another thing), "PAT", "service account" |
| **principal** | Who a request acts as: `Authenticated` (`via: 'session'`) or `KeyAuthenticated` (`via: 'apiKey'`, `session: null`). `authenticate` answers an `Authenticated` unless called with `apiKey: true` | "caller" for the principal's user |
| **standing key** | An API key that is neither revoked nor lapsed: what `maxActive` counts | "active key" |
| **scopes** (of a key) | The OAuth scope tokens stored with an API key at `create` and answered as `principal.scopes`, `null` when unset. Janus never enforces them | "permissions", "roles" |
| **system principal**, **actor** | The caller of `apiKeys.createServiceAsSystem`: `{ actor }`, a label of 1 to 200 characters for trusted server code (a CLI, a job) that has no user and no session. Janus does not verify it; `service.authorizeSystem` decides, and with none the call is refused | "admin user", "service account", "root" |
| **bound object** | The one object (`{ type, id }`) an API key was created for, answered as `principal.bound`; `listBound` and `revokeAllBound` act on its keys. Janus never enforces it | "owner", "tenant" |
| **expiry notice** | The one warning a sweep sends before a key lapses: `expiring({ within })` lists the keys due, `markExpiryNotified(id)` claims one so it is sent once | "reminder" |
| **bearer client** | A client that sends its session token as `Authorization: Bearer` rather than in a cookie | |
| **one-time token** | A single-use token sent by e-mail in a link, for verification, a password reset or a sign-in | "code": a code is typed, a token is followed in a link |
| **sign-in link** | A one-time token sent by e-mail in a link that signs the user in, with no password — what `magicLink.request` issues and `magicLink.confirm` takes, see [sign-in links](magic-link.md). *Magic link* is its common name, and its API's; in prose, *sign-in link*, or *link* where the sentence says which | "magic code", "login link", "passwordless link" |
| **one-time code** | Six digits a user types, checked against a challenge. Two kinds: a **TOTP code**, computed by an authenticator app from the user's secret and never sent — what `secondFactor.activate`, `secondFactor.regenerateRecoveryCodes` and `secondFactor.confirm` take, see [the second factor](second-factor.md); and a **sign-in code**, sent by e-mail — what `signInCode.request` issues and `signInCode.confirm` takes, see [sign-in codes](sign-in-code.md) — or to a phone, by the application: what `phoneCode.request` issues and `phoneCode.confirm` takes, see [codes sent to a phone](phone-code.md). **"Code" alone always means a one-time code**, the kind named by the sentence around it. An error's is written `error.code`, or by its value (`CODE_INVALID`), and said *error code*; the program is *your code* | "OTP", "PIN", "passcode", "magic code"; "code" for an error's `code`, unless written *error code* |
| **phone number** | A user's number as a phone type holds it: the field `phone: 'phone'` (or `{ field, signUp }`, `PhoneConfig`) names, a login of the type — unique, and stored and looked up in **E.164**, the international form: `+`, then 8 to 15 digits, the first not a zero, with separators stripped and a leading `00` read as `+`. No national form is read. See [codes sent to a phone](phone-code.md) | "mobile", "cell", "MSISDN"; "phone" alone for the device of a second factor — that is an *authenticator app* |
| **phone proof** | `phoneVerified: boolean` on every user of a phone type — `PhoneProof` — set the first time a code sent to the current number is confirmed, and cleared when `update` changes the number. The store keeps it as `phoneVerifiedAt`, declared by `users.phoneProof: true`. Its first proof drops the password and the second factor, as an e-mail's does | "phone confirmed", "MSISDN verified" |
| **second factor** | What a user proves at sign-in beyond their password: a TOTP secret their authenticator app holds, `UserRecord.secondFactor`. **Enrolled** once `enroll` stored it, waiting for a first code (`confirmedAt: null`); **active** once `activate` accepted one — `hasSecondFactor`, and only then does `signIn` ask for a code | "2FA", "MFA", "OTP device"; "confirmed" for the state — to *confirm* is to redeem a challenge |
| **avatar** | The record of an account's image, as `UserRecord.avatar`: an opaque `id` the application chose and the `updatedAt` of when it was set, or `null` for none. The *image* is the bytes: janus never stores them — they live in the application's own storage, and the `id` is how the application finds them again, see [account avatars](avatars.md) | "photo", "picture", "profile picture" |
| **proxy route** | The route of the application that streams an avatar's bytes from its storage behind its own session and access check — the only way an avatar is read, never a public, bucket or signed URL. `JanusAvatar.url(size)` of `@softistx/janus-graphql` points at it. See [account avatars](avatars.md#3-the-proxy-route) | "avatar URL" for a public link, "CDN link" |
| **recovery code** | One of ten single-use codes `secondFactor.activate` and `secondFactor.regenerateRecoveryCodes` answer **once** — ten characters, shown `xxxxx-xxxxx` — that `secondFactor.recover` takes instead of a TOTP code, for a user whose authenticator app is gone. Stored only as keyed hashes. Always written in full: *code* alone is a one-time code, and a recovery code is never one | "backup code", "scratch code", "recovery key" |
| **attempt** | One code tried against a challenge, counted by `countAttempt` in the token's `attempts` before the code is checked. A challenge takes five, a second factor's or a sign-in code's | "try"; "retry" is a repeated write, never a guess |
| **challenge** | A secret the visitor keeps, redeemed once with a code — which is what *confirm* means for it. `signIn` answers one instead of a session when the user's second factor is active, for `secondFactor.confirm` — or `secondFactor.recover`, with a recovery code; `signInCode.request` and `phoneCode.request` answer one beside the sign-in code, for `signInCode.confirm` and `phoneCode.confirm` — each takes only its own channel's; `stepUp.request` answers one for `stepUp.confirm`. Stored as its hash, as a one-time token of kind `secondFactor`, `signInCode` or `stepUp`: five minutes or ten by default, and five attempts | "MFA token", "pending session", "ticket" |
| **spent** | A one-time token or a challenge that can no longer be redeemed — `spentAt` set, `TOKEN_SPENT`, and never unset. Spent by its redemption, by its fifth attempt (a wrong code, or a call through another user type's API), by a redemption after it expired, by a refusal that ends it (`USER_INACTIVE`, `TOKEN_STALE`, `SECOND_FACTOR_NOT_ENROLLED`), or by what ends it early: the next `signInCode.request`, `magicLink.request`, `stepUp.request`, `resetPassword.request` or `changeEmail.send` for the same user (at most one of each is live at a time), an `update` that moves the e-mail (every change link), a move of the e-mail by `update` or `changeEmail.confirm` (every sign-in code and magic link of the user), `revokeEmailSignIns` (every one of the address), or a password written by `resetPassword.confirm`, `setPassword` or `changePassword` (every reset link and every second-factor challenge left waiting) | "used up", "invalidated"; "consumed" only in `consumeToken`'s name; "revoked" is a session's |
| **step** | The thirty-second period a TOTP code belongs to. `lastStep` is the step of the last code accepted, and only a later step counts: that is why a code is accepted once | "window", "period", "counter", in prose |
| **seal**, **sealing key** | To seal is to encrypt a TOTP secret — AES-256-GCM, bound to the user's id — before a store sees it; `sealerFor` seals an application's own secrets the same way, under keys derived for its purpose. A sealing key is one `{ id, key }` of `secondFactor.keys`: the first seals, every one opens | "encrypt", "encryption key", "master key", "pepper" |
| **device**, **device token** | A device is a browser or an app a user signs in from, as the client's long-lived cookie — or a bearer client's storage — tells it. A **device token** is what janus signs for it with `devices.keys`, answers as `deviceToken`, and takes back as `device`: `d1.<key id>.<device id>.<mac>`, bound to one user, stored nowhere. A sign-in from a **new device** — one whose token did not prove this user signed in there — answers `newDevice: true` and sends `user.newDeviceSignedIn`. See [devices](devices.md) | "fingerprint", "trusted device", "remembered browser"; "token" alone |
| **token** | Never alone in prose: a *session token*, a *one-time token* or a *device token*. The `tokens` store and the `TOKEN_*` codes are one-time tokens only | |
| **e-mail flow** | `verifyEmail`, `resetPassword` or `changeEmail`: send a one-time token, then confirm it. `magicLink` sends one too, to sign in; `signInCode` sends a one-time code instead | |
| **issued** | What a flow answers for the application to send: an `IssuedToken` from `verifyEmail.send`, `changeEmail.send`, `resetPassword.request` or `magicLink.request`, an `IssuedCode` from `signInCode.request` — the address with it. `@softistx/janus-mail` takes it as it is — `mail.changeEmail(issued, to)` for `changeEmail.send`'s, sent to the new address (janus-mail 0.10.0 or later) | "result", "payload" |
| **notice** | An e-mail that tells a user of a change and asks for nothing: *password changed*, *e-mail changed* — the latter sent to the former address — *two-factor enabled*, *two-factor disabled*, *recovery code used* and *new sign-in*. `@softistx/janus-mail` sends all six | "alert", "notification" |
| **user event** | What happened to a user, once it is written: `user.created`, `user.emailVerified`, `user.passwordReset`, `user.passwordChanged`, `user.emailChanged`, `user.phoneChanged`, `user.secondFactorEnabled`, `user.secondFactorDisabled`, `user.recoveryCodesRegenerated`, `user.recoveryCodeUsed`, `user.newDeviceSignedIn`, `user.avatarChanged`, `user.avatarRemoved`, `user.deleted` — a `UserEvent`, naming the user by id alone — `user.passwordChanged` adds `first`, `user.emailChanged` adds `formerEmail`, `user.phoneChanged` adds `formerPhone`, `user.newDeviceSignedIn` adds `sessionId`, and `user.avatarChanged` and `user.avatarRemoved` add `formerAvatarId` — with an `id` of its own. See [user events](events.md) | "webhook" — a webhook is one way to deliver it; "event" alone where it could be read as `@softistx/janus-telemetry`'s audit log record — on a page about user events, "the event" is fine |
| **step-up**, **fresh** | A step-up is a signed-in user proving again who they are before a sensitive action — `stepUp.request`, then `stepUp.confirm`, with an e-mailed code or, when their second factor is active, their app's — which moves the session's `authenticatedAt` to now and opens no session. A session is **fresh** for `maxAge` after it proved who it is, at the sign-in or by a step-up; `assertFresh` refuses an older one with `STEP_UP_REQUIRED`. See [step-up](step-up.md) | "re-authentication", "sudo mode", "elevated session"; "recent sign-in" once a step-up counts too |
| **configured provider**, **resolved provider** | A *configured* provider is one listed under `social.providers` at wiring. A *resolved* provider is the one `social.resolveProvider(name)` answers at `start`, `link` and `complete`, for providers the application keeps outside its configuration; a configured name wins. See [providers resolved at request time](social.md#providers-resolved-at-request-time) | "dynamic provider" |
| **connection** | In the social guide, one resolved provider as the application stores it, for instance a tenant's own identity provider, named by the provider name its links are keyed by. Not a database connection | "integration", "tenant provider" |
| **OIDC connection** | An upstream OpenID Connect identity provider that one tenant brings, stored by the application as an `OidcConnection` record and read through a `ConnectionSource`; `oidcConnections` of `@softistx/janus-social` answers it as a *resolved provider* named by its `id`. Not a database connection, and not the kit's `connectKit` connections | "SSO config", "tenant provider", "database connection" |
| **step-up request**, **step-up proof** | What one social flow asks the provider for beyond a plain sign-in (`stepUp: { acrValues, maxAge }` on `social.start` / `social.link`) and what `social.complete` echoes once the identity holds it up (`stepUp: { acrValues, maxAge, acr, authTime }`, `null` for a plain flow). Not the session step-up above: it moves no `authenticatedAt`. See [social](social.md#step-up-per-request) | "MFA flag", "acr check" |
| **listener** | The one function `janus({ events })` hands every user event to, after the write and awaited | "handler", "hook", "subscriber" |

### Permissions

| Word | Means | Not |
| --- | --- | --- |
| **model** | What `defineModel()` answers: the subject types, the object types, their relations and permissions | "schema", "policy" |
| **subject type** | A name listed in `subjects`: `auth.types` when wired to `janus()`, your own names otherwise | |
| **object** | What a permission is about: `{ type: 'document', id }`, or a user whose type the model also declares under `types` | "resource" |
| **subject** | Who a permission is about: a user, an object, or a subject set | "principal", "actor" |
| **entity** | `{ type, id }`: a user or an object — a subject that is not a set (`Entity`, `deleteEntity`) | |
| **subject set** | Everyone holding one relation on one object: `team:t1#members`. On a user type the model also declares as an object type, only `setOf()` makes one | "group" — a group is an object with a `members` relation |
| **`setOf`** | The function that makes a subject set from a user or an object and a relation: `setOf(bob, 'managers')`. What it answers is a `SetOf`, and `isSetOf` tells it from a user | |
| **relation** | A named link, stored as tuples or read from a field (`fromField`). Declared under `related`, named in the plural: `members`, `doctors` | |
| **`related`** | The key of an object type that declares its relations: `related: { members: ['staff'] }`. It was `relations` before 0.2, and the old key is refused | "relations" as a key — the word stays for the idea, and for `janus({ relations })` |
| **holder** | What a relation admits: `'staff'`, or the subject set `'team#members'` | |
| **permission** | A name computed from relations and other permissions by its rules. Declared under `permits` | |
| **`permits`** | The key of an object type that declares its permissions, each a list of rules: `permits: { view: ['members'] }`. It was `permissions` before 0.2, and the old key is refused | "permissions" as a key — the word stays for the idea, and for `permissions()` |
| **rule** | One entry of a permission: a relation, another permission, an arrow, or one of them under a condition | |
| **arrow** | A rule that follows a relation to another object's permission or relation: `'teams->view'` | |
| **condition** | A predicate on a rule, written with `when`, run on the `ctx` passed to `can()` and `list()` | |
| **tuple** | One stored fact — object, relation, subject: `team:t1#members@staff:u1` | "grant", "ACL entry" |
| **guarded route** | A route that runs only when its subject holds a permission on the object it serves — `permission()` in `@softistx/janus-hono` | |

### Stores

| Word | Means | Not |
| --- | --- | --- |
| **store** | Where a side keeps its data, behind a port. The **identity stores** are `users`, `sessions` and `tokens`, with an optional `socialLinks` (the accounts linked to an external provider); the **relation store** holds the tuples | "database", "repository" |
| **port** | The interface a store implements: `JanusStores` for the identity stores — named after the package, not the side — and `RelationStore` | "driver" |
| **adapter** | A package implementing the ports for one database: `@softistx/janus-mongo`, `@softistx/janus-drizzle`, `@softistx/janus-redis`. What its `create…Adapter(db)` answers is its stores, keyed as `janus()` takes them — `{ store, relations }` | "plugin", "connector" |
| **integration** | A package fitting Janus into one web framework, one observability library or one mail toolkit: `@softistx/janus-hono`, `@softistx/janus-telemetry`, `@softistx/janus-mail`. It implements no port | "plugin", "adapter" |
| **kit** | A package that opens the connections and wires adapters and integrations into one object for an application: `@softistx/janus-kit`'s `connectKit` answers `{ auth, access, db, redis, ping, close }`. It implements no port, and `janus()` and `permissions()` are still written by the application | "framework", "starter" |

### Answers

The words of [the one rule](../../README.md#the-one-rule): each is a different
answer, and none stands in for another.

| Word | Means |
| --- | --- |
| **absence** | Nothing there: `null`, `[]`, an empty page, `0` |
| **denial** | A permission not held: `false` |
| **failure** | A store that could not answer — an **outage**. It throws `STORE_FAILED`: never an absence, never a denial |
| **refusal** | Anything thrown: a `JanusError` at call time — a taken login, a wrong password, a failure — or a `TypeError` at wiring time, from how the library was called. See [Two kinds of refusal](errors.md#two-kinds-of-refusal) |

## Subjects and the tuple notation

```ts
interface Entity { readonly type: string; readonly id: string }
interface SubjectSet extends Entity { readonly relation: string } // every `relation` of an entity
type Subject = Entity | SubjectSet;
interface RelationTuple { readonly object: Entity; readonly relation: string; readonly subject: Subject }
```

**Subjects are typed**: `{ type, id }` for one entity, `{ type, id, relation }`
for a subject set — everyone holding `members` on `team:t1`. `type` is the same word as a
user's own, so a user id and a subject id are the same thing, and
`subjectOf(user)` is the one-line join between the two sides of the package.
It copies `type` and `id` only, so none of the user's own fields ever reaches
a tuple.

| Function | Answers |
| --- | --- |
| `subjectOf(user)` | `{ type, id }` of any object carrying both |
| `isSubjectSet(subject)` | whether `relation` is a string |
| `setOf(entity, relation)` | the subject set `{ type, id, relation }`, marked: on a user type, the only way to write one |
| `isSetOf(value)` | whether `setOf` made it, or a spread of it |
| `formatEntity(entity)` | `'record:r1'` |
| `formatSubject(subject)` | `'staff:u1'`, or `'team:t1#members'` |
| `formatTuple(tuple)` | `'team:t1#members@team:t2#members'` |
| `parseSubject(text)` | the `Entity` back, or a `SetOf` — a set as `setOf` makes it |
| `parseTuple(text)` | the `RelationTuple` back |

```ts
import { isSubjectSet, parseSubject, parseTuple } from '@softistx/janus';

parseTuple('team:t1#members@staff:u1');
// { object: { type: 'team', id: 't1' }, relation: 'members', subject: { type: 'staff', id: 'u1' } }

const subject = parseSubject('team:t1#members');
if (isSubjectSet(subject)) subject.relation; // 'members'
```

The notation is for messages, logs and tests, not a wire format. No part may
hold `@`, `#` or a parenthesis, and a type may not hold a `:`, so every string
reads one way. `parseTuple` and `parseSubject` refuse anything else with a
**bare `TypeError`** — including Keto's untyped subject, `team:t1#members@grace`,
and the message says what a subject is. Nothing in this package reads a tuple
off the network, so a malformed string came from your own code.

## Ids

```ts
import { type Id, isId, mintedAt, mintId } from '@softistx/janus';

const id: Id = mintId(); // a UUIDv7
isId(id);                // true
isId('42');              // false: not an id this package could have minted
mintedAt(id);            // the Date it was minted, to the millisecond
```

Ids are **minted by the core, not by the store**. They sort in creation order
as strings, so a pagination cursor is simply the last id of a page. Ids are
strictly increasing within a process: inside one millisecond a sequence orders
them, and past 4096 in a millisecond the next millisecond is borrowed.

- **`mintedAt` is not `createdAt`.** A borrowed millisecond, or a clock that
  stepped backwards and was held rather than followed, makes it accurate to
  the millisecond and no further.
- **`mintId(now)` steers ids forward, never back.** Passing a `now` earlier
  than an id already minted in this process holds the last one and keeps
  counting, because a decreasing id would break the cursor. A test that needs
  a fixed instant wants `fixedClock`, not this argument.

The price for an adapter: it cannot reuse an existing numeric primary key. It
stores a `uuid` column, or a 36-character string.

## Pagination

```ts
import { type CursorPage, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, invalidCursor, pageLimit } from '@softistx/janus';

interface CursorPage<T> {
	readonly items: readonly T[];
	readonly nextCursor: string | null; // null on the last page, never undefined
}

pageLimit(undefined, 'listThings'); // 20 — DEFAULT_PAGE_SIZE
pageLimit(500, 'listThings');       // 100 — MAX_PAGE_SIZE, the cap
pageLimit(0, 'listThings');         // TypeError: listThings: limit must be an integer of at least 1, or absent
```

There is **no `total`**: a count over a cursor-paged collection is a second
query whose answer is stale by the time you read it. `while (cursor)` is the
loop:

```ts
let cursor: string | null = null;
do {
	const page = await auth.list({ after: cursor, limit: 100 });
	cursor = page.nextCursor;
} while (cursor);
```

`invalidCursor(where, cursor)` builds the `INVALID_CURSOR` error an adapter
throws for a cursor it did not mint — never a silent first page, which would
make a caller paging a list loop for ever. The message holds the cursor's
length, not its bytes.

## Durations

```ts
type Duration = number | `${number}${'ms' | 's' | 'm' | 'h' | 'd'}`;
```

```ts
import { parseDuration } from '@softistx/janus';

parseDuration('15m', 'tokens.resetPassword'); // 900000
parseDuration(1500, 'session.renewAfter');    // 1500 — a number is milliseconds
```

Every duration option of `janus()` takes this. `'2w'` is a compile error; a
value the type cannot see through — from an environment variable, say — is a
`TypeError` at run time, and the second argument names the option in its
message. One gap is known and written down: `'30 m'`
satisfies the type — TypeScript's `${number}` tolerates the space — and
`parseDuration` refuses it at run time.

## Clocks

```ts
import { type Clock, fixedClock, systemClock } from '@softistx/janus';

interface Clock { now(): Date; sleep?(ms: number): Promise<void> }

systemClock.now();                                   // the default
const clock = fixedClock(Date.UTC(2026, 0, 1));      // a Date or milliseconds; 0 when absent
clock.advance(60_000);
await clock.sleep(5_000);                            // advances 5 s, waits for nothing
clock.set(new Date('2026-02-01T00:00:00Z'));
```

`sleep` is optional and used only by the padding of a refused password sign-in
(a wrong password, an inactive or unverified account); without it that wait is a
real timer. A frozen clock, a `fixedClock()` that nothing advances included,
makes that padding measure 0 ms for a real hasher: it never waits, but each
stale-hash refusal still runs one extra real verify, because a 0 ms sample is
dropped and measured again. In a spec, use a hasher stub that advances the
clock. `fixedClock` is **shipped, not test-only**: testing session expiry needs
it, and so do your own tests. Pass it as `janus({ clock })` — see
[sessions](sessions.md#testing-expiry).

## Background work

```ts
import { background } from '@softistx/janus';

const jobs = background();            // or background((line) => logger.error(line))

jobs.run('welcome mail', () => mailer.send(message)); // returns at once
await jobs.settled();                  // resolves once nothing is running
```

`background(log?)` is a fire-and-forget runner, for work that must not delay
the response. The usual case is a flow that answers the same, in the same time,
whether or not the account exists (sign-up, password reset): respond first, and
send the mail through `run`.

- `run(name, task)` starts `task()` on a later microtask and returns `void`. It
  never throws, neither at once nor later: a rejection, or an error `task`
  throws before returning a promise, is logged as
  `${name} failed in the background: ${error}`, for example
  `welcome mail failed in the background: Error: smtp down`.
- `log` receives that line; the default is `console.error`. A `log` that throws
  is swallowed too.
- `settled()` resolves once no task is running, **including tasks started while
  it waits** (a task that calls `run`). It never rejects. A spec awaits it
  before reading the outbox.
- The types are `Background` and `BackgroundLog`.

```ts
// A request handler: answer first, mail after.
export async function requestReset(email: string) {
	const user = await auth.findByEmail(email);
	if (user) jobs.run('reset mail', () => sendResetMail(user));
	return new Response(null, { status: 202 }); // the same whether or not the user exists
}

// A spec
it('sends the reset mail', async () => {
	await requestReset('ada@example.com');
	await jobs.settled();
	expect(outbox).toHaveLength(1);
});
```

Keep one runner per process (per application, not per request): `settled()`
waits only for the tasks of the runner it is called on. See
[troubleshooting](../troubleshooting.md#name-failed-in-the-background-error).

## See also

- [Permissions](permissions.md) — where subjects and tuples are used
- [Errors](errors.md) — the error classes, also exported from `@softistx/janus`
