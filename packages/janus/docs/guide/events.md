# User events

This page is for hearing what happens to a user once it is written: created,
e-mail verified, password reset or changed, e-mail changed, second factor
turned on or off, recovery codes regenerated or one used, a sign-in from a
new device, a social account linked or unlinked, deleted. Another service can then follow
without polling. `janus` hands each event to one function you give it;
**delivering it is yours** — or
[`@softistx/janus-webhooks`](https://github.com/softistx/janus/tree/develop/packages/janus-webhooks)'s:
`webhooks({ endpoints })` signs and posts each event.

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type UserEvent } from '@softistx/janus';

const received: UserEvent[] = [];

const auth = janus({
	user: z.object({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	events(event) {
		received.push(event);
	},
});

const { user } = await auth.signUp({ email: 'ada@example.com', password: 'correct horse' });
received[0];
// {
//   id: '0199…',            a UUIDv7 minted for this event
//   type: 'user.created',
//   occurredAt: Date,       when the write landed — its createdAt here
//   userId: user.id,
//   userType: 'user',
// }
```

The words — **user event**, **listener** — are defined in
[the vocabulary](vocabulary.md#identities).

## The twenty-three types

| `type` | Sent by | Not sent |
| --- | --- | --- |
| `user.created` | `create` (under the id given, when there is one), `signUp` — once the user is inserted, even if `signUp`'s session then fails to open | for a sign-up refused (`LOGIN_TAKEN`, `USER_INVALID`, `PASSWORD_TOO_SHORT`) |
| `user.emailVerified` | `verifyEmail.confirm`, `verifyEmail.proveFirst` and `setEmailVerified` (turning the flag on; clearing it sends no event); `changeEmail.confirm`, whose link reached the new address; `resetPassword.confirm` and `magicLink.confirm`, whose link proves the e-mail; `signInCode.confirm`, whose code does; `social.complete` replacing an unverified holder ([`social.unverifiedHolder`](social.md#an-unverified-user-holds-the-e-mail)), with the other events of a first proof | for an e-mail already verified — `changeEmail.confirm` to the same address in another case included — or a refused confirm |
| `user.phoneVerified` | `phoneCode.confirm`, the first time a code sent to the user's current number is confirmed, with the other events of a first proof (`user.passwordChanged`, `user.secondFactorDisabled`, `user.avatarRemoved`, `user.apiKeyRevoked`). See [codes sent to a phone](phone-code.md) | for a number already verified; for a user signed up by the code (`user.created` alone: the user is created with the number proved) |
| `user.passwordReset` | `resetPassword.confirm` | for `setPassword` or `changePassword` — they are not resets |
| `user.passwordChanged` | `changePassword` and `setPassword` — a first password set on a user created without one included, which carries `first: true` — once the password is written — even if spending the reset links and second-factor challenges it ends then fails; `signInCode.confirm`, `magicLink.confirm`, `verifyEmail.proveFirst`, `verifyEmail.confirm(token, { firstProof: true })` and `social.complete` replacing an unverified holder ([`social.unverifiedHolder`](social.md#an-unverified-user-holds-the-e-mail)) when their first proof of the e-mail dropped a password, after `user.emailVerified` | for a reset, which is `user.passwordReset` alone; for a `changePassword` refused (`CREDENTIALS_INVALID`) |
| `user.emailChanged` | `update` and `changeEmail.confirm`, when they changed the e-mail — added, replaced or removed. It carries `formerEmail`, the address before | for an update that leaves the e-mail alone, or changes only its case (`Ada@…` for `ada@…`): compared normalised, the same test that makes the new address unverified; for a type with no e-mail; for an update refused |
| `user.phoneChanged` | `update` and `changePhone.confirm`, when they changed the phone number. It carries `formerPhone`, the number before (`null` for none) | for an update that leaves the number alone (compared normalised); for a number only stamped proved; for a type with no phone; for an update or a confirm refused |
| `user.secondFactorEnabled` | `secondFactor.activate`, once the first code made the factor active | for `enroll`, which leaves the factor waiting and asked for nowhere; for a code refused |
| `user.secondFactorDisabled` | `secondFactor.disable`, when it removed an **active** factor; `signInCode.confirm`, `magicLink.confirm`, `verifyEmail.proveFirst`, `verifyEmail.confirm(token, { firstProof: true })` and `social.complete` replacing an unverified holder ([`social.unverifiedHolder`](social.md#an-unverified-user-holds-the-e-mail)) when their first proof of the e-mail removed one, after `user.emailVerified` and any `user.passwordChanged` — even if an outage interrupts the sign-outs | for a user who had no factor, a factor still waiting for its first code — it was never asked for — or a second `disable` |
| `user.recoveryCodesRegenerated` | `secondFactor.regenerateRecoveryCodes`: the codes the user held stopped working | for `activate`, whose first codes come with `user.secondFactorEnabled`; for a code refused |
| `user.recoveryCodeUsed` (not `spendRecoveryCode`, which sends nothing) | `secondFactor.recover`, once the recovery code is spent — even if opening the session then fails | for a recovery code refused. How many are left is not in the event: `secondFactor.recoveryCodesLeft(event.userId)` reads it |
| `user.newDeviceSignedIn` | `signIn`, `secondFactor.confirm`, `secondFactor.recover`, `signInCode.confirm`, `magicLink.confirm` and `signInProven`, given a `device` whose token did not prove this user signed in there — once the sign-in is complete. It carries `sessionId`, the new session's. See [devices](devices.md) | for `signUp`, which mints the first token; for a call given no `device`; for a known device; for a challenge, which opens no session; for a sign-in refused — a wrong password, or a `signIn` refused after its session opened because a password was written meanwhile |
| `user.avatarChanged` | `avatar.set`, when it wrote an id different from the user's current one. It carries `formerAvatarId`, the id replaced, `null` for a first avatar | for the same id set again; for a refused id (`AVATAR_ID_INVALID`) |
| `user.avatarRemoved` | `avatar.remove`, or the first proof of an e-mail (`verifyEmail.proveFirst`, a code, a link, `social.complete` replacing an unverified holder), when the user had an avatar. It carries `formerAvatarId`, the id it had | for a user with no avatar |
| `user.socialLinked` | `social.complete`, when it linked an account: a link flow, an existing user matched by a verified e-mail, or the user a social sign-up created (after `user.created`). It is sent before the sign-in reads its link again, so a sign-in then refused (`FLOW_MISMATCH`, the link removed while it ran; its session is revoked at once) may have sent it, and `user.created`, first. It carries `provider`, never the account's id, and `profile` (the provider's checked `name` and `picture`; in the process only). See [social sign-in](social.md) | for an account already linked to that user; for a refused link (`SOCIAL_ACCOUNT_TAKEN`, `EMAIL_NOT_VERIFIED_FOR_LINK`) |
| `user.socialUnlinked` | `social.unlink`, when it deleted a link; `social.complete` replacing an unverified holder ([`social.unverifiedHolder`](social.md#an-unverified-user-holds-the-e-mail)), once per link it deleted; `social.complete` linking, taking back a link written as the e-mail was proved (after its `user.socialLinked`). It carries `provider` | for a link that is not the user's or not there (`false`); for a refused unlink (`LAST_SIGN_IN_METHOD`) |
| `user.passkeyAdded` | `passkeys.register`, once the passkey is stored. It carries `passkey: { credentialId, name }` | for `registrationOptions`, which stores nothing; for a registration refused (`PASSKEY_INVALID`, `PASSKEY_TAKEN`, a spent challenge) |
| `user.passkeyRemoved` | `passkeys.remove`, when it deleted a passkey; `secondFactor.disable` (and a first proof that removed an active TOTP), once for each passkey it took with the factor. It carries `passkey: { credentialId, name }` | for a passkey that is not the user's or not there (`false`) |
| `user.passkeyCloneSuspected` | `secondFactor.confirmPasskey` and `stepUp.confirmPasskey`, when an assertion's counter did not move forward (both counters non-zero). It carries `passkey: { credentialId, name }` | for a counter of `0`, stored or received, which is always accepted; for any other refusal. The call is refused, the passkey stays active |
| `user.apiKeyCreated` | `apiKeys.create`, once the key is stored. See [API keys](api-keys.md) | for a create refused (`STEP_UP_REQUIRED`, `API_KEY_LIMIT`, …) |
| `user.apiKeyRevoked` | every call that revoked keys: `apiKeys.revoke`, `apiKeys.revokeAll`, `apiKeys.revokeAllBound`, and the password reset and first proof of an e-mail that revoke the user's keys. **One event per call**, carrying `count`, the keys it ended | for a call that ended none (a key already revoked, a user with no standing key); for `delete`, which sends `user.deleted` |
| `user.credentialsCopied` | `copyCredentials`, on the target user, once per run that copied something. Carries `credentials`, the report of the run: states and counts, never a secret. A run that stopped (a refusal or a store failure) with some of it still written sends one more, with `partial: true` and the report of what stayed. [Merging two accounts](account-merge.md) | for a run that copied nothing (everything skipped, kept or not taken), a refusal before any write, or a copy fully withdrawn |
| `user.deleted` | `delete`, when it deleted the user | for a replay that finds nobody, or an id of another user type |

`user.passwordChanged` carries `first`: `true` when the user had no password
before the write (a `setPassword` on an account created without a credential),
`false` for a change and for a first proof that dropped a password. A "your
password was changed" notice skips `first: true`: the user just created that
password. Like `formerEmail`, it stays in the process: an event a webhook
delivers does not carry it.

A reset whose link verifies the e-mail sends both, `user.passwordReset`
first. **A reset does not also send `user.passwordChanged`**: a listener that
cares about every new password handles both types, as the `switch` below
does — one event per write, rather than two a listener would have to tell
apart. Switch on `type`: the twenty-three are a closed set, and TypeScript refuses a
twenty-fourth. A new type is a compile error in a `switch` that exhausts them — the
two recovery-code types, added in 0.10, the two change types, added in
0.14, `user.newDeviceSignedIn`, added in 0.17, the two avatar types, added in 0.29,
the two social types, added in 0.38, and `user.phoneVerified`, added in 0.82, each broke such a `switch` until it handled them.

```ts
function onUserEvent(event: UserEvent): void {
	switch (event.type) {
		case 'user.created':
			return welcomeTheUser(event.userId); // reads the user, then @softistx/janus-mail's mail.welcome
		case 'user.emailVerified':
		case 'user.phoneVerified':
			return unlockFeatures(event.userId);
		case 'user.passwordReset':
		case 'user.passwordChanged':
			return noticeTheUser(event); // @softistx/janus-mail's passwordChanged — see below
		case 'user.emailChanged':
			return noticeTheFormerAddress(event); // to event.formerEmail — see below
		case 'user.secondFactorEnabled':
		case 'user.secondFactorDisabled':
			return noticeTheUser(event); // @softistx/janus-mail's twoFactorEnabled or twoFactorDisabled
		case 'user.recoveryCodesRegenerated':
			return;
		case 'user.recoveryCodeUsed':
			return warnTheUser(event.userId); // a sign-in without their phone — see below
		case 'user.newDeviceSignedIn':
			return warnTheUser(event.userId); // @softistx/janus-mail's newSignIn — see below
		case 'user.avatarChanged':
		case 'user.avatarRemoved':
			// formerAvatarId is null on a first set: nothing to delete — see below
			return event.formerAvatarId == null ? undefined : store.remove({ imageId: event.formerAvatarId });
		case 'user.socialLinked':
		case 'user.socialUnlinked':
			return noticeTheUser(event); // event.provider: 'google'; a notice that a sign-in method changed
		case 'user.deleted':
			return forgetEverywhere(event.userId);
	}
}
```

### Telling the user a recovery code was used

A recovery code used by someone else is a sign-in without the user's phone,
so tell the user each time — and how many codes they have left, which the
event does not carry: `secondFactor.recoveryCodesLeft` reads it, after the
write, so the code just spent is already out of the count.
[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)'s
`recoveryCodeUsed` is the e-mail, in English and French:

```ts
// `mail` is janusMail({ … }), and the user schema holds a name and a locale.
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.recoveryCodeUsed') {
			const user = await auth.get(event.userId);
			const recoveryCodesLeft = await auth.secondFactor.recoveryCodesLeft(user);
			if (recoveryCodesLeft === null) return; // the factor was turned off since
			const when = new Intl.DateTimeFormat(user.locale, {
				dateStyle: 'long',
				timeStyle: 'short',
				timeZone: 'Europe/Paris', // the user's, when you keep it
			}).format(event.occurredAt);
			await mail.recoveryCodeUsed(
				{ name: user.name, locale: user.locale, email: user.email },
				{ when, recoveryCodesLeft }, // "You have 9 recovery codes left."
			);
		}
	},
});
```

With several user types, the count is the type's:
`auth.patient.secondFactor.recoveryCodesLeft(event.userId)`, on
`event.userType`.

### Telling the user a new device signed in

A sign-in from a device the user had not signed in from is how a stolen
password shows, so tell the user.
[`@softistx/janus-mail`](https://github.com/softistx/janus/tree/develop/packages/janus-mail)'s
`newSignIn` is the e-mail — the device, the time and, when you know it, the
place, each your text in the user's locale:

```ts
// `mail` is janusMail({ … }), and the user schema holds a name and a locale.
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.newDeviceSignedIn') {
			const user = await auth.get(event.userId);
			const time = new Intl.DateTimeFormat(user.locale, {
				dateStyle: 'long',
				timeStyle: 'short',
				timeZone: 'Europe/Paris', // the user's, when you keep it
			}).format(event.occurredAt); // the new session's createdAt
			await mail.newSignIn({ name: user.name, locale: user.locale, email: user.email }, { device: 'a new device', time });
		}
	},
});
```

The event has no request, so it cannot say which device: send from the
sign-in's answer instead — `if (signedIn.newDevice) …` — to name it from
the `User-Agent`. [Devices](devices.md#the-e-mail-nxgtjanus-mails-newsignin)
has both.

### Telling the user their password or e-mail changed

A password changed by someone else, or an e-mail moved to their inbox, is how
an account is taken over — so tell the user each time. For a password, read
the user and write to their address. For an e-mail, write to the **former**
address: the new one belongs to whoever changed it. The event carries it,
since nothing else keeps it once the write landed:

```ts
// `mail` is janusMail({ … }), and the user schema holds a name and a locale.
const auth = janus({
	...config,
	async events(event) {
		if (event.type === 'user.passwordChanged' && !event.first) {
			const user = await auth.get(event.userId);
			await mail.passwordChanged({ name: user.name, locale: user.locale, email: user.email });
		}
		if (event.type === 'user.emailChanged' && event.formerEmail != null) {
			const user = await auth.get(event.userId);
			await mail.emailChanged({
				name: user.name,
				locale: user.locale,
				formerEmail: event.formerEmail, // to the inbox the account just left
				newEmail: user.email,
			});
		}
	},
});
```

`formerEmail` is `null` for a user who had no e-mail before the update:
there is no former inbox to tell. The example assumes a required e-mail; with
an optional one, an update that removes it sends the event too, and the user
read back has no `newEmail` to name — check `user.email` before the notice. Pass the same notices on `user.passwordReset`
too, if a reset should be told as well.

## What an event carries

**The user named by id, and nothing else** — with four exceptions, below. No
login, no field of the schema, no password or hash, no session or one-time
token. An event can
land in a queue, a log or another company's endpoint; whoever receives it
reads the rest from where it is kept — `auth.get(event.userId)` — if they
may. A user deleted since is `NOT_FOUND` there, which is the answer.

**The first exception is `formerEmail`, on `user.emailChanged` only**: the address
the user had before the update, as it was stored, or `null` when they had
none. Once the write landed it is kept nowhere else, and a notice to the
inbox the account just left needs it. It is absent from every other type.
`@softistx/janus-webhooks` does not carry it: it strips it before the queue, so
it reaches no endpoint, no queue and no `onGivingUp` report — send the
notice from the listener, in the process that wrote.

**`formerPhone`, on `user.phoneChanged` only, works the same way**: the number the user had before, as it was stored, or `null`. `@softistx/janus-webhooks` strips it too.

**The second is `sessionId`, on `user.newDeviceSignedIn` only**: the id of
the session the new device opened, so a "this wasn't me" page can end that
one. It is absent from every other type, and `@softistx/janus-webhooks` strips
it as it strips `formerEmail`.

**The third is `formerAvatarId`, on `user.avatarChanged` and
`user.avatarRemoved` only**: the avatar id the user had before — `null` on a
first `avatar.set`, always a string on `user.avatarRemoved`. Janus keeps only
the id, so this is how the application learns which image to delete from its
storage once the record no longer points at it. It is absent from every other
type, and `@softistx/janus-webhooks` strips it as it strips `formerEmail`:
delete the image from the `events` listener, in the process that wrote — the
`store.remove` case in the listener at the top of this page, and the
[README's avatar example](../../README.md#avatars--avatar), do exactly this; the whole recipe is in [account avatars](avatars.md).

**The fourth is `provider`, on `user.socialLinked` and `user.socialUnlinked` only**:
the application's name for the provider (`'google'`). Never the provider's
account id, nor its e-mail: read the links with `auth.social.list(userId)`.
`user.socialLinked` also carries `profile`, `{ name?, picture? }`: what the
provider reported about the person, checked (`picture` an absolute `https:` URL,
dropped otherwise). Data, never a trust signal; it stays in the process, like
`formerEmail`, and `@softistx/janus-webhooks` does not deliver it.

**The fifth is `count`, on `user.apiKeyRevoked` only**: how many keys the call
revoked. A bulk revoke (`revokeAll`, `revokeAllBound`, a password reset) sends
one event with its count, never one per key, and a call that revoked nothing
sends none. The event never names a key: its id and its secret stay where the
keys are kept (`auth.apiKeys.list(userId)`). Like `formerEmail`, `count`
stays in the process: a webhook posts the user alone.

A receiver that only gets webhooks never sees `formerAvatarId`, and janus keeps
no former id to ask for. It must keep the id itself: read the user's current
avatar id (`user.avatar?.id`) before calling `avatar.set` or `avatar.remove`,
and delete that image once the call answered.

`id` is minted for the event, a UUIDv7 that sorts by time. Deliver on it:
a queue job id, a primary key, a webhook's `webhook-id` header. Two events
never share one.

## When the listener runs

After the write, **awaited**, before the flow answers. So a listener
that stores the event durably — a job queue, an outbox table — has done so
when `signUp` answers:

```ts
const auth = janus({
	...config,
	async events(event) {
		await jobs.add(event.type, event, { jobId: event.id });
	},
});
```

Where the listener runs within a flow, and what an outage does to it:

| Flow | The listener runs | A store outage after the write |
| --- | --- | --- |
| `create` | after the insert — its last step | — |
| `signUp` | after the insert, **before** the session is opened | fails the call; the event is already sent |
| `verifyEmail.confirm` | after the write — the flow's last step (with `{ firstProof: true }` on an e-mail never verified, as the first-proof flows below) | — |
| `update` | after the write — and, when it moved the e-mail, after the user's pending change links are spent | fails the call with `STORE_FAILED`, the write landed; the event is sent all the same, from a `finally` |
| `changeEmail.confirm` | after the write — the flow's last step: `user.emailChanged`, then `user.emailVerified` | — (a `VERSION_CONFLICT` or `LOGIN_TAKEN` leaves nothing written and sends nothing; the token is already spent) |
| `changePassword`, `setPassword` | **after** the reset links and the second-factor challenges left open are spent | fails the call; the event is sent all the same, from a `finally` |
| `signInCode.confirm`, `magicLink.confirm`, `verifyEmail.proveFirst`, `verifyEmail.confirm` with `{ firstProof: true }`, `social.complete` replacing an unverified holder (which sends `user.socialUnlinked` for each link it deletes before these, and `user.socialLinked` after them) | on an e-mail never verified: **after** every session and API key is revoked and the reset links, second-factor challenges and what a session left waiting (an e-mail change, a link flow, a passkey registration, a step-up) are spent — before the write and again after it — and **before** the new session or second-factor challenge is opened. `user.passwordChanged` follows `user.emailVerified` when a password was dropped, then `user.secondFactorDisabled` when an active second factor was removed, then `user.avatarRemoved` when an avatar was cleared. An e-mail already verified sends nothing | fails the call; the events are sent all the same, from a `finally`. An outage in the sign-outs before the write fails the call with nothing written and nothing sent: the next code, link or `proveFirst` proves the e-mail again |
| `secondFactor.activate`, `secondFactor.regenerateRecoveryCodes`, `secondFactor.disable` | after the write — the flow's last step | — |
| `avatar.set`, `avatar.remove` | after the write — the flow's last step | — |
| `social.complete` (a link), `social.unlink` | after the write — the flow's last step; for a sign-in that links, before the session is opened | fails the call; the event is already sent |
| `secondFactor.recover` | after the recovery code is spent and the session opened — or failed to open | fails the call; the recovery code is spent and the event sent all the same, from a `finally` |
| `signIn`, `secondFactor.confirm`, `secondFactor.recover`, `signInCode.confirm`, `magicLink.confirm`, `signInProven` — `user.newDeviceSignedIn` | **last**, once the session is open and the sign-in complete: after `user.recoveryCodeUsed`, and after the events of a first proof of the e-mail | fails the call, and `user.newDeviceSignedIn` is not sent: it comes only once the sign-in is complete |
| `resetPassword.confirm` | **after** the sessions opened with the old password are revoked, and the other reset links and the second-factor challenges left open are spent | fails the call; the events are sent all the same, from a `finally` |
| `delete` | **after** the user's sessions and one-time tokens are removed, and the relation tuples naming them when `relations` is wired | fails the call; the event is sent all the same, from a `finally` |

So a listener that takes its time never leaves an old session alive after a
reset, one that hears of a password changed finds the older reset links
already spent, and one that checks permissions on `user.deleted` finds the
tuples gone. A retry could not send a lost event either way: `delete` then finds
nobody, and the reset link is spent.

`occurredAt` is the write's own time: the `createdAt` or `updatedAt` it
wrote, the time read just before the deletion — not when the listener ran.

It runs inline, so it costs every flow that sends an event: store the event
and return. Sending an HTTP request from the listener makes every sign-up as
slow as the slowest endpoint, and as fragile.

## When the listener fails

**It fails no flow.** The write happened: answering `signUp` with an error
would tell the visitor their account does not exist when it does, and a retry
would hit `LOGIN_TAKEN`. So a listener that throws, or rejects, is a warning:

```
(node:4242) [JANUS_EVENT_FAILED] Warning: janus: the events listener failed on user.created 0199… for user 0199…: Error
```

It names the event's type, its `id` and the user's id — what it takes to send
it again — and the failure's name, never its message, which may hold anything.
Listen for it where you watch your process's health:

```ts
process.on('warning', (warning) => {
	if ((warning as { code?: string }).code === 'JANUS_EVENT_FAILED') {
		metrics.increment('janus.events.failed');
		logger.error(warning.message);
	}
});
```

## What is not promised

**At most once, from the process that wrote.** The event is handed to the
listener after the write, in memory: a crash between the two loses it, and
nothing sends it later — there is no outbox in the store. What must never
miss one — a billing sync, a search index — also reads the users now and
then, and treats events as the fast path.

**No order across processes.** Two instances each hand their own events to
their own listener. `occurredAt` and the time-sorted `id` let a receiver put
them back in order.

## In a test

```ts
import { expect, it } from 'bun:test';
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type UserEvent } from '@softistx/janus';

it('tells the CRM about a sign-up', async () => {
	const received: UserEvent[] = [];
	const auth = janus({
		user: z.object({ email: z.email() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		events: (event) => void received.push(event),
	});

	const { user } = await auth.signUp({ email: 'ada@example.com', password: 'correct horse' });

	expect(received).toEqual([expect.objectContaining({ type: 'user.created', userId: user.id })]);
});
```

## Signatures

```ts
type UserEventType =
	| 'user.created'
	| 'user.emailVerified'
	| 'user.passwordReset'
	| 'user.passwordChanged'
	| 'user.emailChanged'
	| 'user.phoneChanged'
	| 'user.secondFactorEnabled'
	| 'user.secondFactorDisabled'
	| 'user.recoveryCodesRegenerated'
	| 'user.recoveryCodeUsed'
	| 'user.newDeviceSignedIn'
	| 'user.avatarChanged'
	| 'user.avatarRemoved'
	| 'user.socialLinked'
	| 'user.socialUnlinked'
	| 'user.passkeyAdded'
	| 'user.passkeyRemoved'
	| 'user.passkeyCloneSuspected'
	| 'user.apiKeyCreated'
	| 'user.apiKeyRevoked'
	| 'user.credentialsCopied'
	| 'user.deleted';

interface UserEvent {
	readonly id: Id;           // a UUIDv7, the key to deliver it once
	readonly type: UserEventType;
	readonly occurredAt: Date; // when the write landed: the createdAt or updatedAt written, or the time read just before a deletion
	readonly userId: Id;
	readonly userType: string;
	readonly formerEmail?: string | null; // on user.emailChanged only: the address before, null for none
	readonly formerPhone?: string | null; // on user.phoneChanged only: the number before, null for none
	readonly sessionId?: string;          // on user.newDeviceSignedIn only: the session the new device opened
	readonly formerAvatarId?: string | null; // on user.avatarChanged and user.avatarRemoved only: the avatar id before, null for none
	readonly first?: boolean;             // on user.passwordChanged only: true when the user had no password before
	readonly count?: number;              // on user.apiKeyRevoked only: how many keys the call revoked
	readonly credentials?: CopyCredentialsReport; // on user.credentialsCopied only: the report; in the process only
	readonly partial?: boolean; // on user.credentialsCopied only: true when the run stopped with part of it written; in the process only
	readonly provider?: string;           // on user.socialLinked and user.socialUnlinked only: the application's name for the provider, never the account id
	readonly passkey?: { readonly credentialId: string; readonly name: string }; // on the three passkey events only; stays in the process, a webhook does not carry it
}

type UserEventListener = (event: UserEvent) => void | Promise<void>;

janus({ ..., events?: UserEventListener });
```

`events` that is not a function is a `TypeError` when `janus()` is called —
see [troubleshooting](../troubleshooting.md#janus-events-must-be-a-function-that-takes-a-user-event--webhooks---from-nxgtjanus-webhooks-or-your-own).

## Invitation events

`janus({ invitations })` has its own listener, `invitations.events`, and its
events are **not** `UserEventType`s: an invitation is not a user, and a
listener for users never hears them. Same contract otherwise: called once the
write landed, awaited, and a listener that throws fails nothing (a
`JANUS_EVENT_FAILED` warning names the event).

| `type` | Sent by |
| --- | --- |
| `invitation.issued` | `invitations.issue`, once the invitation is stored |
| `invitation.resent` | `invitations.resend`: the old code stopped working |
| `invitation.revoked` | `invitations.revoke`, and an `issue` that took the place of a pending invitation for the same address |
| `invitation.accepted` | `invitations.accept`, once the invitee is a user and `onAccepted` returned. Not sent when the accept failed and the claim was released |

`invitation.resent` and `invitation.revoked` also carry `by`, the actor's user id, when the call to `resend` or `revoke` named one (the key is absent otherwise).

```ts
invitations: {
	// …
	events: (event) => {
		// { id, type, occurredAt, invitationId, scope, invitedBy }
		if (event.type === 'invitation.accepted') metrics.count('invitation.accepted', { scope: event.scope });
	},
},
```

An event carries the invitation's id and scope and who sent it (`invitedBy`, `null` for an invitation the system issued),
**never the address, the name or the code**: read the rest from where it is
kept. See [Invitations](invitations.md).

## See also

- [E-mail verification, password reset and changing an e-mail](email-flows.md) — the flows that send `user.emailVerified`, `user.passwordReset` and, with `changeEmail`, `user.emailChanged`
- [The second factor](second-factor.md) — `activate` and `disable`, which send `user.secondFactorEnabled` and `user.secondFactorDisabled` — sent too by the first proof of an e-mail by a [code](sign-in-code.md), a [link](magic-link.md#an-account-someone-else-registered) or a [provider replacing an unverified holder](social.md#an-unverified-user-holds-the-e-mail); [recovery codes](second-factor.md#recovery-codes), which send `user.recoveryCodesRegenerated` and `user.recoveryCodeUsed`
- [Devices](devices.md) — the sign-ins that send `user.newDeviceSignedIn`, the device token and the cookie
- [Account avatars](avatars.md) — what to do with `formerAvatarId`, step by step
- [Social sign-in](social.md) — what links and unlinks an account
- [Invitations](invitations.md) — the `invitation.*` events, on their own listener
- [Users](users.md) — `create`, `signUp`, `update`, `delete`
- [Passwords](passwords.md) — `changePassword` and `setPassword`, which send `user.passwordChanged`
- [Troubleshooting](../troubleshooting.md) — `JANUS_EVENT_FAILED`
