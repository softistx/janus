# Social sign-in

This page is for letting users sign in, sign up and link accounts through an
external identity provider (Google, GitHub, …): the flow, the configuration,
every case `social.complete` decides, linking and unlinking, the second factor,
writing a provider, and testing with a fake one.

The core does **no HTTP and knows no protocol**. A provider is an object with
two calls (`SocialProvider`); everything else — the flow's secret, its cookie,
the account links, the sessions — is `@softistx/janus`'s. A ready-made package
of providers, `@softistx/janus-social`, follows; until it ships, write a
provider against the interface ([below](#writing-a-provider)).

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type SocialProvider } from '@softistx/janus';

declare const google: SocialProvider; // see "Writing a provider"
declare const github: SocialProvider;

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
	social: {
		providers: { google, github },
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});

const start = await auth.social.start({ provider: 'google', returnTo: '/dashboard' });
// start.url        — send the visitor there (302)
// start.setCookie  — send it with the redirect
export { start };
```

## How a flow works

1. **`start`** mints a secret, stores a one-time `socialFlow` token for it,
   and derives `state`, `nonce` and the PKCE code verifier from the secret. It
   hands those three to the provider's `authorizationUrl`, and answers the URL,
   the `flow` (the secret and what it binds) and the `setCookie` that carries it.
2. The visitor goes to the provider, and the provider redirects back to your
   callback route with query parameters.
3. **`complete`** takes those parameters and the cookie's value. It checks the
   cookie and the `state`, spends the flow, hands the callback and the same
   three values to the provider's `exchange`, and decides from the identity
   the provider vouches for ([the cases](#what-complete-decides)).

The flow's `provider`, user type and `returnTo` are bound to the stored token:
a cookie edited to name another provider or another `returnTo`, or presented
with another flow's `state`, is refused (`FLOW_MISMATCH`).

```ts
interface SocialFlowStart {
	readonly url: string; // the provider's authorization URL
	readonly flow: string; // a secret: the cookie's value
	readonly expiresAt: Date; // tokens.socialFlow, ten minutes by default
	readonly setCookie: string; // the cookie as a Set-Cookie value
}
```

**The flow is a secret** like a session token. `setCookie` is `HttpOnly` and
`SameSite=Lax` — never `Strict`, which the browser would not send on the
provider's redirect — with the session cookie's `Path`, `Domain` and `Secure`.
Behind a backend-for-frontend, `flow` may be kept in that server's own cookie
instead of `setCookie`; hand it back to `complete` unchanged.
`setCookie` also carries `Max-Age` beside `Expires`. When the session cookie has
no `Domain`, is `Secure` and has `Path=/` (the defaults), the cookie is named
`__Host-janus-social-flow`, a prefix browsers hold to those terms; otherwise
`janus-social-flow`. Always read the name from `auth.social.cookie.name`.
`auth.social.cookie` has `name`, `serialize(flow, expiresAt)` and `clear()` for
reading the cookie and for clearing it after `complete`.

### What a refusal carries

An error raised **after** the flow was authenticated (`SOCIAL_ACCOUNT_TAKEN`,
`EMAIL_NOT_VERIFIED_FOR_LINK`, `SIGN_UP_DISABLED`, `EMAIL_UNVERIFIED`,
`USER_INACTIVE`, `SOCIAL_STEP_UP_UNMET`, and `PROVIDER_ERROR` from the exchange) has `returnTo`, the
path the flow was started with (`null` for none), so a redirect can send the
visitor back with `?socialError=<code>`. It is **not for logs**. `FLOW_MISMATCH`
and `FLOW_EXPIRED` never carry it: nobody vouched for that cookie. Nor does
`FLOW_PURPOSE_MISMATCH` (the flow is spent, `flowSpent: true`). Every
refusal of `complete` also has `flowSpent`: `false` for a missing cookie or a
foreign `state`, refused before anything was spent (keep the cookie, the real
callback may still come), `true` once the flow was spent (clear it). Read `flowSpent === false` as the only reason to keep the cookie: any other error, `flowSpent` unset included, means the flow is gone.

## Step-up per request

`start` and `link` take an optional `stepUp` to ask the provider for more than
a plain sign-in on **this** flow: a stronger authentication context
(`acr_values`), a recent active login (`max_age`), or both.

```ts
const { url, setCookie } = await auth.social.start({
	provider: 'work-idp',
	returnTo: '/billing',
	stepUp: { acrValues: ['urn:example:mfa'], maxAge: 300 },
});

const result = await auth.social.complete({ callback, flow });
if (result.status === 'signedIn' && result.stepUp === null) {
	// A plain flow: nothing was proven. Treat it as the plain sign-in it is.
}
// result.stepUp: { acrValues, maxAge, acr, authTime } — what was asked, what the provider reported
```

- **Shape.** `acrValues`: 1 to 10 strings, each 1 to 128 visible ASCII
  characters without whitespace. `maxAge`: whole seconds, 0 to 2 592 000. At
  least one of the two; anything else is a `TypeError` from `start`. The
  request travels in the flow cookie, which holds 4 096 characters: a long
  `returnTo` with many long `acrValues` that no longer fits is a `TypeError`
  from `start` too (`returnTo and stepUp together are too long for the flow
  cookie`), before the provider is asked, rather than a flow that is dead on
  arrival.
- **The provider opts in** with `supportsStepUp: true` (`@softistx/janus-social`'s
  `oidcProvider`, `oidcStepUp` do from 0.5.0; `google`,
  `microsoft`, `github` and `oauth2Provider` do not). Without it `start` throws a
  `TypeError` before any token: a provider that ignores `acr_values` would
  otherwise look as if it had stepped up. It then sees the request as
  `flow.stepUp` (`{ acrValues: string[] | null, maxAge: number | null }`, or
  `null` for a plain flow) on `authorizationUrl` **and** `exchange`.
- **The core checks the proof**, never the provider. After `exchange` the
  identity must carry `acr` (one of `acrValues`, byte for byte) and `authTime`
  (a `Date`; within `maxAge` of the core's own clock, with 60 s of tolerance in
  both directions, so `maxAge: 0` means "within about a minute"). **Evidence
  that is missing counts as unmet**: `acr_values` is only a request. A flow
  that does not hold up is `SOCIAL_STEP_UP_UNMET` (403, `reason`: `'acr'` or
  `'authTime'` for your logs), spent, with nobody signed in or linked.
- **It is part of the flow.** The request travels in the flow cookie and is
  bound to the stored token: removing or editing it is `FLOW_MISMATCH`. A flow
  without `stepUp` keeps the four-part cookie it always had.
- **Every ending echoes it.** `signedIn`, `secondFactor` and `linked` carry
  `stepUp: SocialStepUpProof | null`; on `secondFactor` the proof is here, not
  asked again at `secondFactor.confirm`.

**Check `result.stepUp` yourself.** A plain flow and a step-up flow of the same
provider complete at the same callback, so a visitor can swap a plain cookie
into the callback of a flow you started with `stepUp`; it is genuine and signs
in with `stepUp: null`. When the sensitive action follows the callback, allow
it only when `result.stepUp !== null` (and, if it matters, that its `acr` or
`authTime` is what you need).

Rolling deploys: an instance from before this version reading a six-part cookie
answers `FLOW_MISMATCH`; the visitor starts again.

## Recording the provider's proof in the session (`federatedAmr`)

A social sign-in records `fed` in `session.amr`. When the provider's ID token
also says how the user authenticated upstream (`acr: 'urn:example:mfa'`,
`amr: ['pwd', 'otp']`), a provider you trust can map those claims into the
session's methods, so step-up policies (`isMultiFactor`, an OAuth approval's
`amr`) see the federated proof:

```ts
oidcProvider({
	issuer: 'https://login.acme.example',
	clientId, clientSecret, redirectUri,
	federatedAmr: {
		acr: { 'urn:example:mfa': ['mfa'] }, // upstream acr -> session methods
		amr: { otp: ['otp'], hwk: ['hwk', 'user'] }, // each upstream amr value
	},
});
// session.amr after a sign-in with acr 'urn:example:mfa': ['fed', 'mfa']
```

- The mapping is **fixed configuration of a provider you trust**: nothing in a
  request, a flow or a stored tenant record can add to it, and unmapped
  upstream values grant nothing. A resolved provider (`resolveProvider`) that
  sets it is checked too: only map claims of an issuer whose configuration
  your own operators control, never a tenant's.
- Only RFC 8176 methods can be granted (`pwd`, `otp`, `hwk`, `user`, `mfa`,
  `sms`, `swk`, `pin`, `fpt`, `face`, `iris`, `retina`, `mca`, `sc`, `tel`,
  `vbm`, `geo`, `kba`, `rba`, `wia`); anything else is a `TypeError`, at wiring
  or when `resolveProvider` answers the provider, and the core records only
  those methods whatever the mapping holds.
  `fed` is always recorded.
- The provider reports the evidence on `SocialIdentity` (`acr`, `amr`); the
  core reads at most 16 `amr` values and ignores one that is not an array of
  strings. `oidcProvider` and `oidcStepUp` read both from the ID
  token; a provider you write sets them itself.
- It records methods on the sign-in's session only. By default a user whose
  type has a second factor still answers its challenge: the upstream `mfa`
  does not replace it. The core keeps no separate `acr` on the session; `amr`
  is the record.

### Skipping the second factor on a provider's word

A provider that has itself asked for a second factor can say so to the core
with `satisfiesSecondFactor: true`, set where you wire the provider:

```ts
const idp = {
	// …the provider's own two calls, and
	federatedAmr: { acr: { 'urn:example:mfa': ['mfa'] } },
	satisfiesSecondFactor: true,
};
```

- **Off by default, and both conditions are needed.** The core opens the
  session with no challenge only when the provider sets the flag **and** the
  methods the mapping granted for this sign-in are multi-factor
  (`isMultiFactor`: `mfa`, or `hwk` with `user`). A sign-in whose evidence is
  one factor, unmapped, or absent is challenged as before, and so is every
  sign-in of a provider without the flag.
- **The first link by e-mail is always challenged.** The flag counts only for
  an account that is already linked. When the sign-in finds a user by e-mail
  and links the provider's account to it for the first time, a user with an
  active second factor answers it whatever the provider proved: the e-mail is
  the only thing tying the two, and the second factor is what stops a provider
  that vouches for an address from taking over its holder's account.
- **It is a trust decision about the issuer.** It holds for an issuer whose
  configuration your own operators control, and the flag is checked like the
  mapping: a value that is not a boolean is a `TypeError`, at wiring or when
  `resolveProvider` answers the provider. Never derive it from a request or a
  tenant record.
- **Freshness is yours to ask.** The flag trusts the issuer's signed word that
  a second factor happened; pair it with `stepUp: { maxAge }` to require a
  recent one.
- `clavixProvider({ trustProviderMfa: true })` sets it for you.

## Configuration

`social` sits on a user type, beside `password`. With several types, each
configures its own; a type that does not configure it has none.

```ts
interface SocialConfig {
	readonly providers?: { readonly [name: string]: SocialProvider };
	readonly resolveProvider?: SocialProviderResolver;
	readonly signUp?: false | ((profile: SocialProfile) => unknown);
	readonly unverifiedHolder?:
		| 'refuse'
		| 'replace'
		| ((
				holder: { readonly id: string; readonly type: string },
				profile: SocialProfile,
		  ) => 'refuse' | 'replace' | Promise<'refuse' | 'replace'>);
	readonly freshWithin?: Duration;
}
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `social.providers` | `{ [name]: SocialProvider }` | required unless `resolveProvider` is given | The providers, by the application's name for each: lowercase letters, digits and `-`, starting with a letter, at most 32 characters. At least one, unless `resolveProvider` names the rest |
| `social.resolveProvider` | `SocialProviderResolver` (`(name) => Promise<SocialProvider \| null>`) | absent | Looks a provider up at request time, [below](#providers-resolved-at-request-time) |
| `social.signUp` | `false \| (profile: SocialProfile) => fields` | absent: a stranger is refused | Answers the fields of a new user from the profile. Only on a type whose login is its e-mail |
| `social.unverifiedHolder` | `'refuse' \| 'replace' \| (holder, profile) => 'refuse' \| 'replace'` | `'refuse'` | What a provider-verified sign-in does with a user who holds the e-mail and never proved it, [below](#an-unverified-user-holds-the-e-mail) |
| `social.freshWithin` | `Duration` | `'10m'` | How recently the session must have proved who it is for `social.link` |
| `tokens.socialFlow` | `Duration` | `'10m'` | How long a flow waits for its callback |

```ts
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type SocialProvider } from '@softistx/janus';

declare const google: SocialProvider;
declare const github: SocialProvider;

const clinic = janus({
	users: {
		patient: {
			schema: z.object({ email: z.email(), name: z.string() }),
			password: { login: 'email' },
			social: { providers: { google, github }, signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? '' }) },
		},
		staff: { schema: z.object({ username: z.string() }), password: { login: 'username' } },
	},
	store: createMemoryStores(),
	hasher: scryptHasher(),
	tokens: { socialFlow: '5m' },
});

await clinic.social.start({ provider: 'github' }); // only patient has social: `type` is optional
```

- **`type`** on `start` is needed only when several user types configure
  `social`; its type then requires it.
- **`signUp` receives a frozen `SocialProfile`**: `provider`, `accountId`,
  `email`, `emailVerified`, and `name` and `picture` when the provider gave them.
  It also carries the provider's raw reported `amr` when there is one; that grants nothing (only `federatedAmr` does).
  Answer the schema's fields. The e-mail field must equal the provider's (else
  `USER_INVALID`, nothing written). A `password` or `active` in the answer is
  ignored: the user is created active, verified, with no password.
- **`signUp` on a type whose login is not its e-mail is refused at compile
  time**, and at wiring with a `TypeError`: a username type would let a provider
  claim a login. A type whose login is its e-mail is one with no password, or
  `password.login` naming the e-mail field.
- **The store needs the `socialLinks` slot.** A type that configures `social`
  on stores without it makes `janus()` throw a `TypeError` naming the type;
  `createMemoryStores()` has it, and so does an adapter that implements
  [`SocialLinkStore`](adapters.md). A bad provider name, no provider and no resolver, a
  `signUp` that is not a function, or a `freshWithin` that is not a duration
  are `TypeError`s at wiring too, and `social` cannot be a user type's name.

## Providers resolved at request time

When the providers are not known at wiring — each tenant of a product brings
its own identity provider, kept in the application's database — give
`social.resolveProvider` instead of (or beside) `providers`:

```ts
import type { SocialProvider, SocialProviderResolver } from '@softistx/janus';

declare function connectionOf(name: string): Promise<SocialProvider | null>;

const resolveProvider: SocialProviderResolver = (name) => connectionOf(name);

const auth = janus({
	user: z.object({ email: z.email() }),
	store: createMemoryStores(),
	social: {
		providers: { google }, // a name listed here always wins
		resolveProvider, // null: not a connection
	},
});

await auth.social.start({ provider: 'acme' }); // any name, known at request time
```

- **The static `providers` come first.** A name listed there never reaches the
  resolver. This holds for a name of **any** user type's `providers`, not only
  this one's: a name another type configures statically is
  `SOCIAL_PROVIDER_UNKNOWN` here, without a call, so a resolver cannot shadow
  a provider configured elsewhere.
- **The resolver only receives names that fit the provider-name pattern**
  (lowercase letters, digits and `-`, starting with a letter, at most 32
  characters); any other name is `SOCIAL_PROVIDER_UNKNOWN` without a call.
- **`null` is `SOCIAL_PROVIDER_UNKNOWN`.** It is asked at `start`, `link` **and
  again at `complete`**, so a connection deleted between the two refuses the
  callback (`flowSpent: true`, with the flow's `returnTo`); the flow is already
  spent by then.
- **A throw propagates untouched**, never turned into `PROVIDER_ERROR`: a
  `StoreFailure` from the application's database keeps its identity, so an
  outage is not read as an unknown provider. At the callback the flow is spent
  before the lookup, so a resolver outage there forces the user to restart.
- **The answer is checked like a static provider**: an object with
  `authorizationUrl` and `exchange`, else a `TypeError` (the resolver's bug).
- **Answer the provider for exactly that name.** One provider answered for every
  name merges accounts across connections.
- **The name is the connection's identity.** The flow cookie binds the name, and
  the link is keyed by it: two tenants never share a link key. Do not reuse a
  name for another identity provider while links to it exist.
- **A per-request step-up works** with a resolved provider: `supportsStepUp` is
  read from the object the resolver answers.
- **Types**: with `resolveProvider`, `provider` is any `string` in `start`,
  `link` and `unlink`; the compile-time check of provider names applies to a
  type that lists `providers` only.
- The resolver runs on every `start` and `complete`: keep it cheap. (`oidcConnections`
  reads one record per call and caches discovery per issuer.)
- **A `PROVIDER_ERROR` the resolver throws at `complete`** carries the flow's
  `returnTo` and `flowSpent: true`, like any provider failure at the callback.

## What `complete` decides

`social.complete` is the callback route. It answers a `SocialCompleted`:

```ts
type SocialCompleted<U, Challenge extends SecondFactorRequired = SecondFactorRequired> =
	| (SignedIn<U> & { provider: string; created: boolean; linked: boolean; replaced: boolean; profile: SocialProfileClaims; returnTo: string | null; stepUp: SocialStepUpProof | null })
	| (Challenge & { provider: string; returnTo: string | null; stepUp: SocialStepUpProof | null })
	| SocialLinked<U>;

interface SocialLinked<U> { status: 'linked'; user: U; link: SocialLink; profile: SocialProfileClaims; returnTo: string | null; stepUp: SocialStepUpProof | null }
interface SocialProfileClaims { name?: string; picture?: string }
interface SocialLink { provider: string; accountId: string; email: string | null; linkedAt: Date }
```

Switch on `status`: `signedIn` has a `session` and a `token` like `signIn`,
`created` (a user was made for this account) and `linked` (this call linked the
account: a sign-up or an e-mail match; `false` for one linked already) and
`replaced` (this call took over an unverified user who held the e-mail,
[below](#an-unverified-user-holds-the-e-mail); `false` otherwise);
Both sign-in variants carry `provider`, the name you gave the provider that vouched.
`secondFactor` is a challenge; `linked` answers a link flow. `returnTo` is the
path the flow was started with, or `null`.

`profile` (on `signedIn` and `linked`) is what the provider reported about the
person, checked: `name` (non-blank, at most 256 characters) and `picture` (an
absolute `https:` URL of at most 2048 characters, with no user or password). A claim that is absent or fails
its check is left out, never an error, so `profile.picture === undefined` means
"nothing usable". The `user.socialLinked` event carries the same `profile`, for a
background job; it is sent only when a link is created, so a sign-in through a link
that already exists is answered by the result alone. The core fetches nothing and
stores nothing: see [the provider's picture as the user's avatar](avatars.md#use-the-providers-picture-as-the-users-avatar).

For a sign-in flow, the provider's identity decides, in this order:

| The identity | Answer | Event |
| --- | --- | --- |
| Its account is linked to a user of this flow's type | `signedIn`, `created: false`, `linked: false` | none |
| Its account is linked to a user of **another type** | `SOCIAL_ACCOUNT_TAKEN` (409) | none |
| Linked user is inactive | `USER_INACTIVE` (403) | none |
| Not linked; a user of the type holds its e-mail, the provider vouches for it **and** the user verified it | the account is linked, `signedIn`, `linked: true` | `user.socialLinked` |
| Not linked; a user holds the e-mail, but the provider or the user does not vouch for it | `EMAIL_NOT_VERIFIED_FOR_LINK` (409) | none |
| …as above, the provider vouches, the user never verified, and `social.unverifiedHolder` answers `'replace'` | the user is taken over, `signedIn`, `linked: true`, `replaced: true` | `user.socialUnlinked` per link deleted, the events of a first proof (`user.emailVerified`, …), then `user.socialLinked` |
| Not linked; nobody holds the e-mail; `social.signUp` is set; the provider vouches for the e-mail | a user is created, verified, no password; `signedIn`, `created: true`, `linked: true` | `user.created`, then `user.socialLinked` |
| …as above, but the provider does not vouch for the e-mail, or gave none | `EMAIL_UNVERIFIED` (403); nobody is created | none |
| …as above, with `social.signUp` absent or `false` | `SIGN_UP_DISABLED` (403) | none |

The e-mail is compared the way a login is: `Ada@Example.test` matches
`ada@example.test`. Two sign-ups racing for one address create one user; the
loser is linked to it, as an e-mail match is. A sign-up whose link cannot be
written (the account taken meanwhile, a store outage) is rolled back: the user
is deleted again, so the application sees `user.created` then `user.deleted`,
and the original failure is the one thrown.

### An unverified user holds the e-mail

By default a user who holds the provider's e-mail and never proved it blocks
the sign-in: `EMAIL_NOT_VERIFIED_FOR_LINK`, every time. That is the safe
answer when somebody may have registered the address with a password of their
own: linking would leave them a way in. But where anyone can create an
unverified account for an address (open sign-up, a sign-in code or link that
creates the user), it also lets them lock the real owner out of the provider
sign-in, one address at a time, until the account is verified or deleted.

`social.unverifiedHolder` chooses:

```ts
const auth = janus({
	user: z.strictObject({ email: z.email(), name: z.string() }),
	store: createMemoryStores(),
	social: {
		providers: { google },
		// 'refuse' (default) | 'replace' | a function, to decide per provider or address
		unverifiedHolder: (holder, profile) =>
			profile.provider === 'google' && profile.email?.endsWith('@example.com')
				? 'replace'
				: 'refuse',
	},
});

const done = await auth.social.complete({ callback, flow });
if (done.status === 'signedIn' && done.replaced) {
	// audit: the unverified account done.user.id was taken over through done.provider
}
```

With `'replace'`, the provider's proof counts as the **first proof of the
e-mail**, with the ending a first sign-in code or `verifyEmail.proveFirst`
gives it, and more:

1. the user is read again; an inactive one is `USER_INACTIVE`, nothing touched;
2. the first proof is written, under the version read: the e-mail is verified,
   and the password, the avatar, the second factor and its recovery codes go.
   The passkeys and the API keys go too, every session is revoked, and what
   the password opened and what a session left waiting are spent (reset links,
   second-factor challenges, an e-mail change, a link flow, a passkey
   registration, a step-up), with the events of a first proof;
3. every social account linked to the user is deleted (`user.socialUnlinked`
   each): whoever held the account could have linked their own. One delete
   failing does not stop the next;
4. sessions, keys and waiting tokens are swept **again**, for what a sign-in
   through one of those links opened meanwhile;
5. the provider's account is linked (`user.socialLinked`), and the session
   opens: `linked: true`, `replaced: true`.

A sign-in through one of those links that is still running is refused once it
reads the link again ([below](#a-link-removed-during-a-sign-in)).

- **Only when the provider vouches.** `emailVerified: false` is
  `EMAIL_NOT_VERIFIED_FOR_LINK` whatever the option says, and the function is
  not asked. A verified user is never replaced: they are linked as before,
  `replaced: false`, and keep everything.
- **The function** (type `SocialUnverifiedHolder`) **is asked with** the holder (`id`, `type`) and the frozen
  `SocialProfile` (`provider`, `accountId`, `email`, …). Anything it answers
  other than `'replace'` refuses; a throw propagates, nothing touched. Answer
  from your own configuration (which provider owns which domain), never from
  the request.
- **Trust is yours to place.** `'replace'` trusts every configured provider's
  `emailVerified` for every address. A provider that vouches for addresses it
  does not control (a self-hosted one, a tenant's own) could take over any
  unverified account: allow those only for the domains they own, with the
  function.
- **What the user's fields held stays**: the name and the other schema fields
  written at sign-up are not reset. Overwrite them from `done.user` and the
  provider's profile if they matter.
- **What other packages issued stays too**: the core revokes sessions and API
  keys, not the OAuth grants and refresh tokens `@softistx/janus-oauth` issued
  for the user. Revoke them when `replaced` is `true` if an unverified user
  could approve a client.
- **A link the holder left at the provider is refused.** A link flow started
  before the proof and completed after it is `FLOW_MISMATCH`, spent; one not
  yet at the provider is `FLOW_EXPIRED`. This holds for every first proof of
  an e-mail, and for a user who verifies their e-mail, or confirms an e-mail
  change, between `social.link` and its callback: they start the link again.
- **An outage midway is safe to retry.** Until the e-mail is verified, the
  next sign-in runs the same steps again; a write landing between the read
  and the proof is `VERSION_CONFLICT`, and the visitor starts the flow again.
  An outage after the proof's write still tries every link and both sweeps,
  then throws, and leaves the account verified with no credential: the next
  sign-in links it as a verified user's and answers `replaced: false`, so
  record the takeover from `user.emailVerified` as well if you audit it.
- **A link whose delete failed is refused.** The proof also writes
  `user.socialLinksSince`, in the same write. A link older than it is not a
  way in: a sign-in or a step-up through it is `FLOW_MISMATCH`, spent, and
  the link is deleted (`user.socialUnlinked`). A link flow that finds one is
  refused the same way; the visitor starts again. If that delete fails too,
  the refusal stands and is tried again next time. The link made by the
  provider that replaced the holder is not older, and works.
  `social.list` still shows a link that could not be deleted, until a sign-in
  or `social.unlink` removes it; `social.unlink` does not count it as a way in,
  and [`copyCredentials`](account-merge.md) skips it. An ordinary first proof
  (a code, a link, a phone) does not write the field: it deletes no link.
- A value that is not `'refuse'`, `'replace'` or a function is a `TypeError`
  at wiring.

**Two of these answers reveal that an account exists**:
`EMAIL_NOT_VERIFIED_FOR_LINK` and `SIGN_UP_DISABLED` — as `findByEmail` does.
Neither is told to a stranger by any other flow, so answer them to the visitor
only as far as that is acceptable to you.

### A link removed during a sign-in

A social sign-in writes its session (or its second-factor challenge), then
reads the link once more. A link unlinked, or deleted by a takeover, in the
meantime refuses the sign-in with `FLOW_MISMATCH`: the session is revoked or
the challenge spent, and no `user.newDeviceSignedIn` is sent. A read that
fails does the same and throws `STORE_FAILED`. The visitor starts again.

### A callback route

```ts
import { JanusError, statusOf } from '@softistx/janus';
import { auth } from './auth';

function flowOf(request: Request): string {
	const pattern = new RegExp(`(?:^|; )${auth.social.cookie.name}=([^;]*)`);
	return pattern.exec(request.headers.get('cookie') ?? '')?.[1] ?? '';
}

export async function callback(request: Request): Promise<Response> {
	const headers = new Headers();
	headers.append('set-cookie', auth.social.cookie.clear()); // spent whatever happens next
	try {
		const done = await auth.social.complete({ callback: new URL(request.url).searchParams, flow: flowOf(request) });
		headers.set('location', done.returnTo ?? '/');
		if (done.status === 'signedIn') {
			headers.append('set-cookie', auth.cookie.serialize(done.token, done.session));
		}
		// with janus({ secondFactor }) wired, done.status may also be 'secondFactor': see below
		return new Response(null, { status: 302, headers });
	} catch (error) {
		if (!(error instanceof JanusError)) throw error;
		// error.reason on PROVIDER_ERROR is for your logs, never for the body
		return Response.json({ code: error.code }, { status: statusOf(error.code), headers });
	}
}
```

- **Clear the cookie on every outcome.** A refused flow is spent too (below).
- **`complete` is spent once the `state` matched**, whatever follows —
  `PROVIDER_ERROR`, `SIGN_UP_DISABLED`, a refusal: the next callback is
  `FLOW_EXPIRED` and the visitor starts again.
- **`FLOW_MISMATCH`** leaves the flow alone when it is only the cookie missing
  or the callback's `state` foreign, so a forged callback cannot burn a real
  flow. A cookie whose contents were edited, or a link flow completed by
  somebody else, is `FLOW_MISMATCH` **and** spends the flow.
- **`FLOW_PURPOSE_MISMATCH`** (400) answers a flow of the other kind than the
  `purpose` the caller named, and spends it. `start` and `link` answer the same
  kind of `flow` string, and `complete` alone tells them apart, so an endpoint
  that is only for linking (or only for signing in) says so:

  ```ts
  // The "finish linking" endpoint: a sign-in flow is refused, never signed in.
  await auth.social.complete({ callback, flow, current, purpose: 'link' });
  // The sign-in callback: a link flow is refused even with `current` passed.
  await auth.social.complete({ callback, flow, purpose: 'signIn' });
  ```

  The check runs before the provider is called, so nothing is exchanged,
  linked or signed in. `purpose` left out accepts either kind.
- **`PROVIDER_ERROR`** (502) wraps anything the provider threw, with the
  original as `cause`, and carries `reason`: `denied` (the visitor refused),
  `refused` (any protocol failure) or `unreachable`. `reason` is for logs.
  A `JanusError` the provider throws passes through unchanged.
- `callback` must be a `URLSearchParams`; anything else is a `TypeError`.

## The second factor and devices

`complete` takes the `SignInOptions` every sign-in takes, and finishes the way
`signIn` does: a user with an active second factor gets a challenge, not a
session.

```ts
const done = await auth.social.complete({ callback, flow }, { device: deviceCookie ?? null });
if (done.status === 'secondFactor') {
	// (with janus({ secondFactor }) wired) done.challenge — keep it in a short-lived HttpOnly cookie, then:
	// await auth.secondFactor.confirm(done.challenge, code, { device: deviceCookie ?? null });
}
if (done.status === 'signedIn') {
	done.newDevice;   // true when the device was new: user.newDeviceSignedIn was sent
	done.deviceToken; // keep it in the device cookie
}
```

A second factor needs `janus({ secondFactor })` and a new device needs
`janus({ devices })`; see [the second factor](second-factor.md) and
[devices](devices.md). A user the call just created has no second factor, so a
social sign-up answers `signedIn`.

## Linking and unlinking

Linking an account to a signed-in user takes the session `authenticate`
answered, **not a bare user reference**: freshness is the session's, and a
session that proved who it is longer ago than `social.freshWithin` (ten minutes
by default) is `STEP_UP_REQUIRED`; ask for a [step-up](step-up.md) and try again.

```ts
import { auth } from './auth';

export async function link(request: Request): Promise<Response> {
	const current = await auth.authenticate(request); // Authenticated<User> | null
	if (current === null) return new Response(null, { status: 401 });

	const start = await auth.social.link(current, { provider: 'github', returnTo: '/settings' });
	const headers = new Headers({ location: start.url });
	headers.append('set-cookie', start.setCookie);
	return new Response(null, { status: 302, headers });
}

// the callback authenticates again and hands the same session to complete:
//   const current = await auth.authenticate(request);
//   const done = await auth.social.complete({ callback, flow, current });
//   // { status: 'linked', user, link: { provider, accountId, email, linkedAt }, returnTo }
```

- **No e-mail match is required**: the account may carry any e-mail, or none.
- **Do not use `sameSite: 'strict'` on the session cookie when you link.**
  The provider's callback is a cross-site navigation, and a Strict cookie is
  not sent on it: the callback sees no session, the link flow ends in
  `FLOW_MISMATCH` and is spent. Use `lax` for the session cookie.
- **A link flow is for the user who started it.** Completed with no `current`,
  or another user's, it is `FLOW_MISMATCH`, and the flow is spent; a link flow
  cannot be completed as a sign-in. So is one started before the user's
  e-mail was proved and completed after: the user starts the link again.
- **An account already linked to this user** answers `linked` with no write
  and no event. **One linked to another user**, or to a user of another type,
  is `SOCIAL_ACCOUNT_TAKEN`: one provider account links to one user per
  instance, so one Google account cannot be both a patient and a staff member.
- **An inactive user** is `USER_INACTIVE` at the callback. A new link sends
  `user.socialLinked`; it opens no session.

```ts
await auth.social.list(user);                                      // readonly SocialLink[], oldest first; [] for nobody
await auth.social.unlink(user, { provider: 'github', accountId }); // true if this call deleted it, false for one not theirs or not there
await auth.social.countLinks({ provider: 'github' });              // how many accounts are linked through it; 0 for none
```

`countLinks` is what an admin screen calls before deleting a provider: refuse
while it answers more than `0`. It counts in the partition the instance's
store is bound to (`createMongoStores(db, { partition })`), so one tenant never
sees another's links. It needs a store that implements the optional
`countSocialLinks(provider)`: `createMemoryStores()`, `janus-mongo` and
`janus-drizzle` do; a store without it makes the call throw `UNSUPPORTED`
(`UnsupportedError`, `slot` and `operation` set).

`unlink` refuses with `LAST_SIGN_IN_METHOD` (409) when the link is the user's
only way to sign in. It counts **a password, the user's other links and, on a
type with no password, a verified e-mail** (the e-mail signs in by link or code).
It is a read and then a delete, not a lock: two concurrent unlinks of a user's
last two links can both pass. A deleted link sends `user.socialUnlinked`.

`accountId` is the provider's identifier: keep it out of logs and events.
Events carry the `provider` only.

## `returnTo`

`returnTo` is a path of your own site the visitor lands on after the callback.
It is checked at `start` and `link`, before anything is issued, and bound into
the flow. It must start with a single `/` and be at most 2048 characters, with no
`//` start, no `\`, no control character and no scheme: `//evil.test`,
`/\evil.test`, `/.//evil.test` (a browser reads it as `//evil.test`) and `https://evil.test` are all `RETURN_TO_INVALID` (400); so is any empty, `.` or `..` segment before the query (`/a//b`, `/a/../b`). A query
and a fragment are fine (`/billing?plan=pro#top`). Absent, `returnTo` is `null`.

`isReturnTo(value)` is the same check as a predicate, exported for the code that
redirects: run it again on a `returnTo` before you send the visitor there, even
one `complete` or a refusal handed you.

```ts
import { isReturnTo } from '@softistx/janus';

const target = isReturnTo(done.returnTo) ? done.returnTo : '/';
```

## Writing a provider

```ts
interface SocialProvider {
	authorizationUrl(flow: {
		state: string;
		nonce: string;
		codeVerifier: string;
		stepUp: SocialStepUpRequest | null; // see "Step-up per request"
	}): Promise<URL>;
	exchange(flow: {
		callback: URLSearchParams;
		state: string;
		nonce: string;
		codeVerifier: string;
		stepUp: SocialStepUpRequest | null;
	}): Promise<SocialIdentity>;
	readonly supportsStepUp?: boolean; // true: sends stepUp to the provider and reports acr / authTime
}

interface SocialIdentity {
	readonly accountId: string; // the provider's stable id for the account: an OIDC `sub`
	readonly email: string | null;
	readonly emailVerified: boolean; // the provider's claim; false when it cannot vouch
	readonly name?: string;
	readonly picture?: string;
	readonly acr?: string; // the sign-in's authentication context class (OIDC `acr`), at most 256 characters
	readonly authTime?: Date; // when the user last actively authenticated (OIDC `auth_time`)
}
```

`acr` and `authTime` are checked on **every** identity, plain flow or not: an `acr` that is not a string of at most 256 storable characters, or an `authTime` that is not a valid `Date`, is `PROVIDER_ERROR` (`reason: 'refused'`), so a provider reports them well formed or leaves them out.

The core mints the secret and derives `state`, `nonce` and `codeVerifier` from
it; the provider owns its client id, its redirect URI and its scopes. **The
provider must**:

- put `state` and `nonce` in the authorization URL and send the S256 challenge
  of `codeVerifier` (`code_challenge_method=S256`);
- on `exchange`, refuse a callback whose `state` is not the one given, trade the
  `code` with `codeVerifier`, and check the ID token's `nonce`, issuer, audience
  and signature;
- treat a callback carrying `error` (`access_denied`) as a failure, not an
  identity;
- report **`emailVerified` honestly**: `true` only when the provider says the
  account holds the address. The core links accounts by e-mail on that claim
  alone, so a provider that answers `true` by default hands accounts away. A
  provider that cannot vouch answers `false`.

A minimal skeleton, for a provider that speaks OIDC:

```ts
import type { SocialIdentity, SocialProvider } from '@softistx/janus';

const authorize = 'https://idp.example/authorize';
const token = 'https://idp.example/token';
const redirectUri = 'https://app.example/auth/idp/callback';
const clientId = 'client-id';
const clientSecret = process.env['IDP_SECRET'] ?? '';

async function s256(verifier: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
	return Buffer.from(digest).toString('base64url');
}

export const idp: SocialProvider = {
	async authorizationUrl({ state, nonce, codeVerifier }) {
		const url = new URL(authorize);
		url.search = new URLSearchParams({
			response_type: 'code',
			client_id: clientId,
			redirect_uri: redirectUri,
			scope: 'openid email profile',
			state,
			nonce,
			code_challenge: await s256(codeVerifier),
			code_challenge_method: 'S256',
		}).toString();
		return url;
	},

	async exchange({ callback, state, nonce, codeVerifier }): Promise<SocialIdentity> {
		if (callback.get('error') !== null) throw new Error(`denied: ${callback.get('error')}`);
		if (callback.get('state') !== state) throw new Error('state mismatch');
		const response = await fetch(token, {
			method: 'POST',
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code: callback.get('code') ?? '',
				redirect_uri: redirectUri,
				client_id: clientId,
				client_secret: clientSecret,
				code_verifier: codeVerifier,
			}),
		});
		if (!response.ok) throw new Error(`token endpoint answered ${response.status}`);
		const claims = await verifyIdToken(await response.json(), { nonce }); // signature, iss, aud, exp, nonce — yours
		return { accountId: claims.sub, email: claims.email ?? null, emailVerified: claims.email_verified === true };
	},
};

declare function verifyIdToken(
	tokens: unknown,
	expected: { nonce: string },
): Promise<{ sub: string; email?: string; email_verified?: boolean; name?: string }>;
```

Both calls are asynchronous and may throw anything: a failure becomes
`PROVIDER_ERROR` with the original as `cause`, and a `JanusError` you throw
yourself (a `SocialError` with `PROVIDER_ERROR`) passes through. An identity the
core cannot keep — an empty or over-512-character `accountId`, one with a NUL,
a missing `email` or a non-boolean `emailVerified` — is `PROVIDER_ERROR` too.

## Testing with a fake provider

A fake provider does no HTTP, hands out the identity you register for a
callback `code`, and checks `state` as a real one does. The package's own specs
use the same shape.

```ts
import { expect, it } from 'bun:test';
import { z } from 'zod';
import { createMemoryStores, janus, scryptHasher, type SocialIdentity, type SocialProvider } from '@softistx/janus';

function fakeProvider(identities: Record<string, SocialIdentity>): SocialProvider {
	return {
		async authorizationUrl({ state }) {
			return new URL(`https://idp.test/authorize?state=${state}`);
		},
		async exchange({ callback, state }) {
			const identity = identities[callback.get('code') ?? ''];
			if (callback.get('state') !== state || identity === undefined) throw new Error('invalid_grant');
			return identity;
		},
	};
}

it('signs a stranger up through the provider', async () => {
	const auth = janus({
		user: z.object({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher(),
		social: {
			providers: { idp: fakeProvider({ c1: { accountId: 'sub-1', email: 'ada@example.test', emailVerified: true, name: 'Ada' } }) },
			signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
		},
	});

	const start = await auth.social.start({ provider: 'idp', returnTo: '/home' });
	const state = new URL(start.url).searchParams.get('state') ?? '';
	const done = await auth.social.complete({ callback: new URLSearchParams({ code: 'c1', state }), flow: start.flow });

	expect(done).toMatchObject({ status: 'signedIn', created: true, linked: true, returnTo: '/home' });
});
```

Register a different `emailVerified` or an existing user to drive the other
rows of [the table](#what-complete-decides). Every refusal is a `SocialError` (or
`EmailUnverifiedError`, `UserInactiveError`) with a `code`; see
[Errors](errors.md#the-codes).

## See also

- [Errors](errors.md) — the ten social codes and their statuses
- [User events](events.md) — `user.socialLinked` and `user.socialUnlinked`
- [Account avatars](avatars.md#use-the-providers-picture-as-the-users-avatar) — using the provider's `profile.picture` as the avatar
- [The second factor](second-factor.md), [devices](devices.md) and [step-up](step-up.md) — what `complete` and `link` hand over to
- [Writing an adapter](adapters.md) — the `socialLinks` slot
- [Troubleshooting](../troubleshooting.md) — by the message you see
