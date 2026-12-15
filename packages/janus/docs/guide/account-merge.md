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

const report = await copyCredentials({
	from: { auth: oldAuth, user: oldUser }, // what janus() answered, and a user (any `{ id }`)
	to: { auth: newAuth, user: newUser },
	take: { password: true, secondFactor: true, passkeys: true, socialLinks: true },
});
// {
//   password: 'copied',
//   secondFactor: 'copied',
//   recoveryCodesReset: true,
//   passkeys: { copied: 2, skipped: 0 },
//   socialLinks: { copied: 1, skipped: 0 },
// }
```

`take` is required and lists every kind: nothing is taken by default, and a
`take` that asks for nothing is refused.

## What each kind does

| Kind | What lands on the target | What it never does |
| --- | --- | --- |
| `password` | The hash, as it is. The target must have a verifier that reads its prefix (`hasher` or `verifiers`), else `password-unverifiable`. | Overwrite a password the target already has: another hash is `'kept-target'`, the same one `'unchanged'`. |
| `secondFactor` | The TOTP seed, opened with the **source** instance's keys and sealed again under the **target** instance's first key, for the target user's id. The two instances may use different keys. | Replace an active second factor of the target with another seed (`second-factor-differs`). It copies only an **active** factor; one still waiting for its first code is left behind. |
| recovery codes | Nothing. See below. | |
| `passkeys` | Each credential with its `credentialId`, `publicKey` and `counter`, and the `rpId` and `userHandle` it was registered with (the source's `rpId` and the handle `base64url(utf8(source user id))` when the record names none). | Accept a credential id another user of the target holds (`passkey-held`), or one whose `rpId` the target does not list in `passkeys.legacyRpIds` (it could never sign in). |
| `socialLinks` | Each `(provider, subject)` link. | Link a subject another target user holds (`social-link-held`), or a provider the target does not configure. |

The source keeps all of its credentials: this is a copy, not a move.

### Recovery codes

A recovery code is stored as a hash keyed to the user's id and the instance's
sealing key, so a hash copied onto another user, or to an instance with another
key, can never match. Copying them would give the user codes that look valid and
fail. The target therefore gets the second factor **with no recovery codes**,
and the report says `recoveryCodesReset: true` when the source had some. Tell
the person, and have them mint new ones with `secondFactor.regenerateRecoveryCodes`.
The old codes still work on the old account.

## Order of work: validate, then write

Everything is read and checked before the first write; a refusal writes
nothing. Then:

1. the password and the second factor go in **one** atomic `updateUser`, under
   the version that was read (a user who changed meanwhile is a `StoreConflict`
   and nothing else is written);
2. the passkeys are inserted one by one, then checked again against the target
   (a disabled second factor or an unproved address withdraws them);
3. the social links are inserted one by one.

The stores share no transaction, so a store failing between two writes
(`StoreFailure`) leaves what was written. **Run the same call again**: every kind
skips what the target user already holds, so it finishes the rest, and the report
counts the skipped. Running it twice never duplicates and never changes
what a first run wrote.

## What it checks first

- `from.auth` and `to.auth` must be what `janus()` answered in this process, and
  the two users must exist and be active. The same user of the same instance (or
  of two instances over one store) is refused.
- The target user's e-mail (and phone) must be proved before a second factor or a
  passkey is copied, as for `passkeys.register`: the first proof would drop them.
- Without `passkeys.firstFactor`, a passkey needs an active second factor on the
  target, so ask for `secondFactor` too.
- The target's `passkeys.maxPerUser`.
- The options are data: own properties only (a polluted prototype is never read),
  no accessor, no key the call does not list.

## What it does not do

- No event is emitted and nothing is logged. The report holds counts and states:
  never a hash, a seed, a recovery code, a credential id or a subject.
- It does not merge the two users' own fields, sessions or permissions, and does
  not delete or disable the source.
- It never reads the user from a request: pass ids from your own data.

## Refusals

A refusal is a `CopyCredentialsRefusal` (a `TypeError`) with a `reason` to switch
on: `invalid-options`, `unknown-instance`, `same-user`, `source-missing`,
`target-missing`, `source-disabled`, `target-disabled`, `password-unsupported`,
`password-unverifiable`, `second-factor-unconfigured`, `secret-unreadable`,
`second-factor-differs`, `passkeys-unconfigured`, `passkey-held`,
`passkey-rpid-unlisted`, `passkey-limit`, `passkey-needs-second-factor`,
`social-unconfigured`, `social-provider-unknown`, `social-link-held`. An
unproved target address is the usual `EMAIL_UNVERIFIED` /
`PHONE_CHANGE_NEEDS_PROOF`, and a store that fails is a `StoreFailure`. Each is in
[Troubleshooting](../troubleshooting.md#copying-credentials-copycredentials).

Passkeys imported from an instance of another `rpId` need the old one in the
target's `passkeys.legacyRpIds`: see [Passkeys registered under another
rpId](passkeys.md#passkeys-registered-under-another-rpid-merging-instances).
