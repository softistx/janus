# The second factor over GraphQL

This page is for letting users hold a TOTP second factor — the six-digit codes
of an authenticator app — and answer its challenge at sign-in, from a GraphQL
API: the schema, the resolvers, the cookies, the step-up and the policy you
keep. It is opt-in: nothing here is declared by `janusTypeDefs`, and a server
without a second factor imports none of it.

What the factor is in Janus, the sealing keys, the states of a factor and
the recovery codes are
[`@softistx/janus`'s second-factor guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/second-factor.md).
This package only puts `auth.secondFactor` and `auth.stepUp` in the schema.

## The schema

```ts
import {
	janusMaskError,
	janusSecondFactorTypeDefs,
	janusTypeDefs,
	secondFactorChallengeOut,
	secondFactorResolvers,
	secondFactorViewerFields,
	useJanus,
} from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const typeDefs = /* GraphQL */ `
	type Query { viewer: Viewer @authenticated }
	type Mutation { signIn(email: String!, password: String!): SignInResult! }
	type Viewer {
		email: String!
		secondFactor: JanusSecondFactorStatus!
		sessionConfirmedUntil: String
	}
	extend type SecondFactorSignedIn { user: Viewer! }
	union SignInResult = SecondFactorSignedIn | JanusSecondFactorChallenge
`;

const options = { auth, freshWithin: '10m' } as const;

const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, janusSecondFactorTypeDefs, typeDefs],
		resolvers: {
			...secondFactorResolvers(options),
			Viewer: secondFactorViewerFields(options),
			SecondFactorSignedIn: { user: (signedIn: { user: unknown }) => signedIn.user },
		},
	}),
	plugins: [useJanus({ auth })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`secondFactorResolvers` returns `Query` and `Mutation` keys: merge the map with
yours (`mergeResolvers`) rather than spreading it beside resolvers that have
the same keys. It throws a `TypeError` when `auth` has no `secondFactor` surface;
with several user types name the one with `type`. The SDL
`extend`s `Query` and `Mutation`, so your `typeDefs` declare them.

| Operation | What it does |
| --- | --- |
| `secondFactor` (`Query`) | `{ enabled, recoveryCodesLeft }` for the signed-in user: `enabled` once the factor is active, `recoveryCodesLeft` null without one |
| `sessionConfirmedUntil` (`Query`) | When the session's last proof plus `freshWithin` ends; null without `freshWithin` |
| `enrollSecondFactor` | `{ secret, uri }`: show `uri` as a QR code, `secret` beside it. `SECOND_FACTOR_ACTIVE` when a factor is active |
| `activateSecondFactor(code)` | The first code of the app: the factor is active, ten recovery codes answered once |
| `regenerateRecoveryCodes(code)` | Ten new codes on a current code of the app; the old ones stop working |
| `disableSecondFactor(code)` | Removes the factor on a current code: a step-up of the request's session checks it |
| `confirmSecondFactor(challenge, code)` | Redeems a sign-in's challenge; sets the session cookie |
| `recoverSecondFactor(challenge, recoveryCode)` | The same with a recovery code; `recoveryCodesLeft` answers what remains |
| `requestStepUp` / `confirmStepUp` | See [the step-up](#the-step-up) |

`Viewer.secondFactor` and `Viewer.sessionConfirmedUntil` are the same
resolvers as the two `Query` fields, for your own `Viewer`:
`secondFactorViewerFields(options)` returns both.

## Signing in

The password sign-in is yours: `auth.signIn` answers `status: 'secondFactor'`
for a user whose factor is active. Answer it as `JanusSecondFactorChallenge`:

```ts
signIn: async (_: unknown, args: { email: string; password: string }, ctx: { request: Request }) => {
	const result = await auth.signIn(args);
	if (result.status === 'secondFactor') {
		return { __typename: 'JanusSecondFactorChallenge', ...secondFactorChallengeOut(result, ctx.request) };
	}
	// set the session cookie as your sign-in does, then answer a SecondFactorSignedIn
},
```

Pass `ctx.request` to `secondFactorChallengeOut`: the challenge is single-use,
and the response then carries `Cache-Control: no-store` (through `useJanus()`'s
`onResponse`, over HTTP). Without it nothing is sent, and no cache is told not
to keep the challenge.

`requestStepUp` also answers a single-use `challenge`, and its response carries `Cache-Control: no-store` too.

The client then asks for a code and calls `confirmSecondFactor(challenge,
code)`, or `recoverSecondFactor(challenge, recoveryCode)` for a lost phone.
Either sets the session cookie through `useJanus()` and answers
`SecondFactorSignedIn`: `userId`, `expiresAt`, `newDevice`, `method` (`totp` or
`recovery`, to tell the two apart; an application building its own
`SecondFactorSignedIn` must supply it) and, after a recovery,
`recoveryCodesLeft`. `methods` lists `totp` and, for a user with a
passkey, `passkey` with its `passkeyOptions` (a JSON string); a passkey
answer goes to `confirmSecondFactorPasskey` of
[the passkeys guide](passkeys.md).

- **`answerToken: true`** answers the session token in `token` and sets no
  cookie, for a backend-for-frontend that keeps it in its own cookie. A
  response that answers the token carries `Cache-Control: no-store` (through
  `useJanus()`'s `onResponse`, over HTTP), so no cache keeps it.
- **`device: true`** (or the device cookie's options) tracks the device as a
  sign-in mutation does; it needs `janus({ devices })`.
- A wrong code is `CODE_INVALID` with `attemptsLeft`; the fifth wrong code
  spends the challenge (`TOKEN_SPENT`).

## The step-up

`requestStepUp` issues a challenge for the signed-in user; `confirmStepUp`
checks the code and stamps the request's session as freshly confirmed.

- **A user with an active factor** confirms with the code of their app
  (`via: 'secondFactor'`); nothing is sent.
- **Any other user** gets a code by e-mail (`via: 'email'`), which you send:
  give `sendStepUpCode`, called with `issued.email`, `issued.code` and the
  context. Without it, such a step-up is a `TypeError` (a 500): the package
  has no mailer of its own.

```ts
const options = {
	auth,
	freshWithin: '10m',
	sendStepUpCode: (issued) => mail.stepUp(issued, { name: issued.user.name }),
};
```

The answer never carries the code. `confirmStepUp` answers `{ confirmedAt,
confirmedUntil }`; `confirmedUntil` is null without `freshWithin`.

## Your policy

The core asks for no fresh session before it enrolls, activates, regenerates
or disables a factor: that is your decision, as options.

| Option | Effect |
| --- | --- |
| `freshWithin: '10m'` | The four writes call `requireFresh(ctx, '10m')` first: an older session is `STEP_UP_REQUIRED`, 403. `sessionConfirmedUntil` and `confirmStepUp` answer when the proof ends |
| `guard(action, user, ctx)` | Runs before each write, after the freshness check, with `action` one of `enroll`, `activate`, `regenerateRecoveryCodes`, `disable`. Throw to refuse: an admin who must keep the factor, an e-mail the account must have proved |
| `signInGuard(user, ctx)` | Runs on `confirmSecondFactor` and `recoverSecondFactor` once the code verified, **before the code is spent and before the session, its cookie and the device-trust token exist**. Throw to refuse: an upstream account that was disabled. See [Refusing a sign-in by policy](#refusing-a-sign-in-by-policy) |
| `sendStepUpCode(issued, ctx)` | Sends the e-mailed step-up code |

```ts
secondFactorResolvers({
	auth,
	freshWithin: '10m',
	guard: (action, user) => {
		if (action === 'disable' && roleOf(user) === 'admin') {
			throw new GraphQLError('the factor is required of an admin', {
				extensions: { code: 'FORBIDDEN', http: { status: 403 } },
			});
		}
	},
});
```

### Refusing a sign-in by policy

`signInGuard(user, ctx)` is for a sign-in the second factor proved but your
policy refuses. It runs on `confirmSecondFactor` and `recoverSecondFactor`
once the code (or recovery code) matched, and before anything is spent or
opened: no session, no session cookie, no device-trust token, and the
challenge is not spent and the recovery code stays as it was (the attempt
the call counted stays counted). A thrown `GraphQLError`
is answered as it is, so nothing has to be revoked and the browser holds no
cookie. It has the same shape as `passkeyResolvers({ signInGuard })`, which
guards `confirmSecondFactorPasskey` (the passkey way to answer the same
challenge) with the same option: give both the same policy.

```ts
import { GraphQLError } from 'graphql';

secondFactorResolvers({
	auth,
	device: true,
	signInGuard: async (user, ctx) => {
		if (await isDisabledUpstream(user)) { // your own check
			throw new GraphQLError('Account disabled', {
				extensions: { code: 'ACCOUNT_DISABLED' },
			});
		}
	},
});
```

A wrong code never reaches it. It needs `@softistx/janus` with the `guard`
option of `secondFactor.confirm` and `recover`; a value that is not a function
is a `TypeError` at wiring.

`janus-graphql` counts no attempts of its own: the core counts five per
challenge, and five app codes per user per 15 minutes across
`regenerateRecoveryCodes`, `disableSecondFactor` and `confirmStepUp`.
`activateSecondFactor` is not counted by the core: rate-limit it as any
authenticated form. Activating does not sign the user's other sessions out;
do it in your own resolver wrapper when your policy asks for it.

## One auth instance per request

`auth` may be a function of the GraphQL context, as `useJanus({ auth })` and
`passkeyResolvers({ auth })` allow, for a server that builds one `janus()`
instance per tenant:

```ts
const authFor = (ctx: { host: string }) => instances.get(ctx.host);

const options = { auth: authFor, freshWithin: '10m' } as const;

createYoga({
	schema: createSchema({
		typeDefs,
		resolvers: mergeResolvers([secondFactorResolvers(options), mine]),
	}),
	plugins: [useJanus({ auth: authFor, types: ['user'] })],
	context: ({ request }) => ({ host: new URL(request.url).host }),
});
```

- The function runs on every second-factor field (and on each `Viewer` field of
  `secondFactorViewerFields()`), may return a promise, and its answer is bound
  once per instance. `null` or `undefined` (no tenant for this host) is
  `UNAUTHENTICATED`, 401.
- An instance is checked when it is chosen: one with no `secondFactor` is a
  `TypeError` on that request, not at wiring.
- Give `useJanus()` the same function, so `@authenticated`, `ctx.janus` and the
  field resolvers agree on the instance. Challenges, the factor and the
  step-ups live in the chosen instance's store.
- `type`, `answerToken`, `device`, `freshWithin`, `guard`, `signInGuard` and `sendStepUpCode`
  apply to every instance the function answers.

## Traps

- **The writes need a session, not an API key.** Under `useJanus({ apiKey:
  true })` a key authenticates as its owner; `enrollSecondFactor`,
  `activateSecondFactor`, `regenerateRecoveryCodes`, `disableSecondFactor`,
  `requestStepUp` and `confirmStepUp` answer it `UNAUTHENTICATED`, so a key
  can neither change its owner's factor nor cancel their step-ups.
- **No cache.** `enrollSecondFactor`, `activateSecondFactor` and
  `regenerateRecoveryCodes` answer a secret or the recovery codes, once, with
  `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over HTTP).
- **`disableSecondFactor` also removes every passkey** of the user: in
  Janus a passkey is a second factor beside TOTP, never instead of it.
- **A user type with no e-mail has no `stepUp`**, so `disableSecondFactor`,
  `requestStepUp` and `confirmStepUp` throw a `TypeError` naming themselves
  for it; the other fields work. Limit the resolvers to a type with an e-mail
  with `type`.
- **Your own `requestStepUp` and `confirmStepUp`** collide with the shipped
  fields: see [the step-up guide](step-up.md#the-resolvers).

## Errors

A refusal of the core is rethrown as its `GraphQLError`, which
`janusMaskError()` answers with its code and status:

| Code | When |
| --- | --- |
| `CODE_INVALID` | a wrong or reused code; `attemptsLeft`, and `reason: 'throttled'` with `retryAfter` once the window is spent |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | an unknown, spent or lapsed challenge: sign in or step up again |
| `SECOND_FACTOR_ACTIVE` | `enrollSecondFactor` over an active factor |
| `EMAIL_UNVERIFIED` | `enrollSecondFactor` or `activateSecondFactor` while the account's e-mail is not proved |
| `SECOND_FACTOR_NOT_ENROLLED` | `activateSecondFactor` before an enrolment; a write that needs an active factor without one |
| `STEP_UP_REQUIRED` | a stale session, with `freshWithin` |
| `UNAUTHENTICATED` | no session, on a signed-in operation |
