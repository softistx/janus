# Merging two accounts: `copyCredentials`

You moved people from one janus instance to another and some of them have an
account in each. `copyCredentials` copies one user's sign-in credentials onto a
user of the other instance, so the person signs in to the new account with what
they used on the old one: the password, the authenticator app, the passkeys and
the social accounts.

It is an **operator step**, called from a script or an admin tool in a process
that holds both instances. It is not a request handler: the credentials of
somebody else must never be copyable by a signed-in user.

```ts
import { copyCredentials } from '@softistx/janus';

declare const oldAuth: object; // what janus() answered for the old instance
declare const newAuth: object; // ... and for the new one
declare const oldUser: { id: string }; // any user of the old instance
declare const newUser: { id: string };

const report = await copyCredentials({
	from: { auth: oldAuth, user: oldUser },
	to: { auth: newAuth, user: newUser },
	take: { password: true, secondFactor: true, passkeys: true, socialLinks: true },
});
// {
//   password: 'copied',
//   secondFactor: 'copied',
//   recoveryCodesReset: true,
//   passkeys: { copied: 2, skipped: 0, held: 0, conflicts: 0 },
//   socialLinks: { copied: 1, skipped: 0 },
// }
```

`take` is required and lists every kind: nothing is taken by default, and a
`take` that asks for nothing is refused.

## Who may be merged: both users proved their contact

Both users must have **proved** their e-mail and their phone number, for every
kind, the password and the social links included. An unproved address is typed
in by whoever registered it, so copying from it would let a stranger who
registered a victim's address carry the victim's credentials away, and copying
onto it would hand the credentials to that stranger. The source must be proved
(`source-unproved`, before anything is copied) and so must the target
(`target-unproved`). Prove the address first (`verifyEmail`, `phoneCode.confirm`).

A source with an active second factor cannot give its password or its links to
a target that would sign in without one (`second-factor-required`): take
`secondFactor` too, or enrol one on the target first. Otherwise the merge would
turn two-step sign-in into one step.

## What each kind does

| Kind | What lands on the target | What it never does |
| --- | --- | --- |
| `password` | The hash, as it is. The target must have a verifier that reads its prefix (`hasher` or `verifiers`), else `password-unverifiable`. | Overwrite a password the target already has: another hash is `'kept-target'`, the same one `'unchanged'`. A copied password is stamped with the target's clock, not the source's date. |
| `secondFactor` | The TOTP seed, opened with the **source** instance's keys and sealed again under the **target** instance's first key, for the target user's id. The two instances may use different keys. | Replace an active second factor of the target with another seed (`second-factor-differs`). It copies only an **active** factor; one still waiting for its first code is left behind. |
| recovery codes | Nothing. See below. | |
| `passkeys` | Each credential with its `credentialId`, `publicKey` and `counter`, and the `rpId` and `userHandle` it was registered with (the source's `rpId` and the handle `base64url(utf8(source user id))` when the record names none). | Take a credential id another user of the target holds (it is left to them and counted in `held`, so squatting an id cannot block a merge), or one whose `rpId` is neither the target's own `rpId` nor one of its `passkeys.legacyRpIds` (it could never sign in: `passkey-rpid-unlisted`). One the target already holds with another public key is left as it is and counted in `conflicts`. |
| `socialLinks` | Each `(provider, subject)` link. A source link older than the source's `socialLinksSince` is not copied (counted `skipped`); a copied link older than the target's takes the target's date. A pair the target already holds is left as it is and counted `skipped`, even when it is older than the target's `socialLinksSince`: the target keeps a link its sign-in refuses (and deletes), so link that account again afterwards. | Link a subject another target user holds (`social-link-held`), or a provider the target does not configure. |

The source keeps all of its credentials: this is a copy, not a move.

### The report

| Field | Values |
| --- | --- |
| `password` | `'copied'`, `'unchanged'` (the target holds the same hash), `'kept-target'` (it holds another one, left alone), `'none'` (the source has none), `'not-taken'` |
| `secondFactor` | `'copied'`, `'unchanged'` (the target holds the same seed), `'none'` (the source has no active factor), `'not-taken'` |
| `recoveryCodesReset` | `true` exactly when `secondFactor` is `'copied'`: the target has the factor and no recovery code |
| `passkeys.copied` / `socialLinks.copied` | written by this run |
| `passkeys.skipped` / `socialLinks.skipped` | already on the target user (same key), left as they are |
| `passkeys.held` | registered to another user of the target: left to them |
| `passkeys.conflicts` | the target user holds that credential id with another public key: left as it is, to look into |

### Recovery codes

A recovery code is stored as a hash keyed to the user's id and the instance's
sealing key, so a hash copied onto another user, or to an instance with another
key, can never match. Copying them would give the user codes that look valid and
fail. The target therefore gets the second factor **with no recovery codes**,
and the report says `recoveryCodesReset: true` whenever a second factor was copied. Tell
the person, and have them mint new ones with `secondFactor.regenerateRecoveryCodes`.
The old codes still work on the old account.

## Order of work: validate, then write

Everything the plan can reach is read and checked before the first write, and
such a refusal writes nothing. Then:

1. the password and the second factor go in **one** atomic `updateUser`, under
   the version that was read (a user who changed meanwhile is a `StoreConflict`
   and nothing else is written);
2. the passkeys are inserted one by one, then the target is read again; a target
   removed, disabled, no longer proved, or without its second factor withdraws
   the passkeys of this run;
3. the social links are inserted one by one, then the target is read again, and
   the links of this run are withdrawn the same way.

The stores share no transaction, so two things can happen after the first write:

- **A store fails** (`StoreFailure`), at any position of a step: the passkeys
  or links this run already inserted in that step are withdrawn, what earlier
  steps wrote stays. If a withdrawal also fails, the error you get is the
  original, with the failures on its `cause` as an
  `AggregateError([prior, ...failures])` (`prior` only when the original
  already had a `cause`).
- **The target changes under the run**, or another user takes a credential id
  or a social account at any position: a `CopyCredentialsRefusal`, the same
  withdrawal.

A run withdraws only what it inserted itself, by the target user and the
credential, so a credential another user holds is never touched.

### What stayed: `afterWrite`, `copiedBeforeFailure`, `partial`

When a run stops, **what still stored on the target** decides three signals,
so you never have to guess:

- `error.afterWrite` on a `CopyCredentialsRefusal` is `true` when the password
  or second factor was written, or passkeys or links were not withdrawn. It is
  `false` for a refusal before any write, a passkeys-only run fully withdrawn,
  or a first link held.
- A `StoreFailure` has no `afterWrite`. `copiedBeforeFailure(error)` answers,
  for any error the call threw, the report of what stayed, or `undefined` when
  nothing did. A kind that did not land reads `'not-taken'` and zero copied.
- One `user.credentialsCopied` event with `partial: true` and that report goes
  to your `events` listener. A refusal before any write, or a copy fully
  withdrawn, sends none. Like `credentials`, `partial` stays in your process:
  a webhook does not carry it.

```ts
import { copiedBeforeFailure } from '@softistx/janus';

declare const attempt: () => Promise<unknown>; // your call to copyCredentials

try {
	await attempt();
} catch (error) {
	const stayed = copiedBeforeFailure(error);
	if (stayed !== undefined) {
		// part of the copy is on the target: log `stayed` (counts only), then run the call again
	}
	throw error;
}
```

**Run the same call again** once the cause is gone: every kind skips what the
target user already holds, so it finishes the rest. Running it twice never
duplicates and never changes what a first run wrote.

## What it checks first

- `from.auth` and `to.auth` must be what `janus()` answered in this process, and
  the two users must exist and be active.
- The two sides must be two instances: the same user of the same store is
  `same-user`, and any other pair that shares a store or an instance is
  `same-instance`. This is decided on the instance and its store object: two
  separate `janus()` wrappers built over one database (two connections to it,
  two store objects) are **not** detected as the same instance, so never give
  `copyCredentials` two such wrappers: the two "users" would be one account
  written onto itself.
- Without `passkeys.firstFactor`, a passkey needs an active second factor on the
  target, so ask for `secondFactor` too.
- The target's `passkeys.maxPerUser`.
- The options are data: own properties only (a polluted prototype is never read),
  no accessor, no key the call does not list.

## After the merge

- **The source stays live.** Nothing is moved, so the person can still sign in
  to the old account, and a TOTP code can be replayed on the other instance
  inside its validity window, since each instance tracks its own last step.
  Disable or purge the source's credentials once the merge is done.
- **Peppers and custom hashers.** The hash is copied as it is. If the old
  instance verified it with a pepper or a custom hasher, the target needs the
  same verifier (`verifiers`), else `password-unverifiable`; a verifier that
  answers differently on the target breaks the sign-in with no refusal.
- **A store failure's `cause` may carry store data** (a driver message, a
  document id). Log it where you would log the store's own errors, and never
  show it to a user.
- A run that copied something emits one `user.credentialsCopied` event on the
  target user. It carries `credentials`, the report, in the process only: a
  webhook delivers the type and the user, nothing more. A run that copied
  nothing emits none.

## What it does not do

- It logs nothing. The report and the event hold counts and states: never a
  hash, a seed, a recovery code, a credential id or a subject.
- It does not merge the two users' own fields, sessions or permissions, and does
  not delete or disable the source.
- It never reads the user from a request: pass ids from your own data.

## Refusals

Every refusal is a `CopyCredentialsRefusal` (a `TypeError`) with a closed
`reason` and `afterWrite`. Switch on the reason:

```ts
import { CopyCredentialsRefusal } from '@softistx/janus';

declare const attempt: () => Promise<unknown>; // your call to copyCredentials

try {
	await attempt();
} catch (error) {
	if (!(error instanceof CopyCredentialsRefusal)) throw error; // a StoreFailure, a bug
	switch (error.reason) {
		case 'source-unproved':
		case 'target-unproved':
			// ask the person to prove their address first
			break;
		case 'second-factor-required':
			// take secondFactor too, or enrol one on the target
			break;
		case 'target-missing':
		case 'target-disabled':
		case 'passkey-held':
		case 'social-link-held':
			if (error.afterWrite) {
				// a race: part of the copy landed. Run the call again.
			}
			break;
		default:
			throw error; // a wiring or data problem: see Troubleshooting
	}
}
```

The reasons: `invalid-options`, `unknown-instance`, `same-user`,
`same-instance`, `source-missing`, `target-missing`, `source-disabled`,
`target-disabled`, `source-unproved`, `target-unproved`,
`second-factor-required`, `password-unsupported`, `password-unverifiable`,
`second-factor-unconfigured`, `secret-unreadable`, `second-factor-differs`,
`passkeys-unconfigured`, `passkey-held`, `passkey-rpid-unlisted`,
`passkey-limit`, `passkey-needs-second-factor`, `social-unconfigured`,
`social-provider-unknown`, `social-link-held`. Only
`target-missing`, `target-disabled`, `target-unproved`,
`passkey-needs-second-factor`, `passkey-held` and `social-link-held` can come
once the run has begun to write, and `afterWrite` says whether anything of it
remains (see above). A store that fails is a `StoreFailure`. Each is in
[Troubleshooting](../troubleshooting.md#copying-credentials-copycredentials).

Passkeys imported from an instance of another `rpId` need the old one in the
target's `passkeys.legacyRpIds`: see [Passkeys registered under another
rpId](passkeys.md#passkeys-registered-under-another-rpid-merging-instances).

A shared error object (one instance thrown by a failing store on several runs) carries the report of the last run that failed on it: a later run that leaves nothing clears it.

After a `StoreFailure`, read the target again before relying on the report: a write may have committed before the store threw, so the report can undercount what stayed.
