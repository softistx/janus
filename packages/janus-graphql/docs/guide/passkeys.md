# Passkeys

This page is for letting users hold passkeys as a second factor, and sign in
with one, from a GraphQL API: the schema, the resolvers, how the browser's JSON
travels, the cookies, the guards and the errors. It is opt-in: nothing here is
declared by `janusTypeDefs`, and a server without passkeys imports none of it.

What a passkey is in Janus (a second factor beside TOTP, never instead of it),
the wiring of `janus({ passkeys })`, the verifier and the counter rule are
[`@softistx/janus`'s passkeys guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/passkeys.md).
This package only puts `auth.passkeys` and `auth.secondFactor.confirmPasskey` in the schema.

## The schema

```ts
import {
	janusMaskError,
	janusPasskeyTypeDefs,
	janusTypeDefs,
	passkeyResolvers,
	useJanus,
} from '@softistx/janus-graphql';
import { createSchema, createYoga } from 'graphql-yoga';

const typeDefs = /* GraphQL */ `
	type Query { me: Viewer @authenticated }
	type Mutation { noop: Boolean }
	type Viewer { email: String! }
	extend type PasskeySignedIn { user: Viewer! }
`;

export const yoga = createYoga({
	schema: createSchema({
		typeDefs: [janusTypeDefs, janusPasskeyTypeDefs, typeDefs],
		resolvers: {
			...passkeyResolvers({ auth }),
			PasskeySignedIn: { user: (signedIn) => signedIn.user },
		},
	}),
	plugins: [useJanus({ auth })],
	maskedErrors: { maskError: janusMaskError() },
});
```

`janusPasskeyTypeDefs` (also `graphql/janus-passkeys.graphqls`) `extend`s your
`Query` and `Mutation`, so both must exist, and it uses `@authenticated`, so
`janusTypeDefs` goes beside it. `passkeyResolvers` returns the keys `Query` and
`Mutation`: with resolvers of your own on either, merge the maps
(`mergeResolvers` from `@graphql-tools/merge`) instead of spreading over them.
`passkeyResolvers` throws a `TypeError` at wiring when `auth` has no
`passkeys` (see [troubleshooting](../troubleshooting.md#typeerror-passkeyresolvers-auth-has-no-passkeys--)).

| Field | Guard | Answers |
| --- | --- | --- |
| `passkeys` (on `Query`) | `@authenticated` | `[JanusPasskey!]!`, oldest first: `credentialId`, `name`, `transports`, `aaguid`, `backupEligible`, `backedUp`, `createdAt`, `lastUsedAt` (ISO-8601). Never the public key or the counter |
| `passkeyRegistrationOptions` (on `Query`) | `@authenticated` | `JanusPasskeyRegistration!`: `options` (JSON text), `challenge`, `expiresAt`. It makes and stores a challenge, though it is a query; its response carries `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over HTTP) |
| `registerPasskey(challenge: String!, response: String!, name: String!)` | `@authenticated` | `JanusPasskey!`. The core asks for a fresh session |
| `renamePasskey(credentialId: ID!, name: String!)` | `@authenticated` | `Boolean!`: `false` for a passkey that is not the user's |
| `removePasskey(credentialId: ID!)` | `@authenticated` | `Boolean!`: whether this call removed it. The core asks for a fresh session |
| `confirmSecondFactorPasskey(challenge: String!, assertion: String!)` | none | `PasskeySignedIn!`: `token`, `userId`, `expiresAt`, `newDevice` |

`registerPasskey` and `removePasskey` carry no `@fresh`: the core refuses a
session older than `passkeys.freshWithin` (10 minutes by default) with
`STEP_UP_REQUIRED`, 403, so the client runs the [step-up](step-up.md) and
retries, and the window stays the one `janus({ passkeys })` configured.

## JSON travels as strings

The browser's options, responses and assertions are JSON the verifier shaped
and the page passes along untouched, so they are `String`s in the schema:

```ts
// 1. Registration
const { options, challenge } = (await gql(`{ passkeyRegistrationOptions { options challenge } }`)).passkeyRegistrationOptions;
const credential = await navigator.credentials.create({ publicKey: parseCreationOptionsFromJSON(JSON.parse(options)) });
await gql(
	`mutation($c: String!, $r: String!) { registerPasskey(challenge: $c, response: $r, name: "Laptop") { credentialId } }`,
	{ c: challenge, r: JSON.stringify(credential.toJSON()) },
);
```

A `response` or `assertion` that is not JSON is `BAD_USER_INPUT`, 400, with a
fixed message and **before anything is spent**; the text is never echoed back.

## Signing in with a passkey

The sign-in mutation is yours (`auth.signIn`, a code, a link): when it answers
`SecondFactorRequired`, show `result.methods` and hand `result.passkeyOptions`
to the page. Social sign-in already does: `SocialSecondFactor` carries
`methods: [String!]!` and `passkeyOptions: String` (JSON text, null without a
passkey). The page then calls:

```graphql
mutation($c: String!, $a: String!) {
  confirmSecondFactorPasskey(challenge: $c, assertion: $a) { userId expiresAt newDevice user { email } }
}
```

- **The session** is set as a cookie through `useJanus()`'s `onResponse`, as
  `socialSignInComplete` does. With `passkeyResolvers({ auth, answerToken: true })` no
  cookie is set and `PasskeySignedIn.token` answers the session token, for a
  BFF that forwards it as `Authorization: Bearer`. A response that answers the
  token carries `Cache-Control: no-store` (through `useJanus()`'s `onResponse`,
  over HTTP), so no cache keeps it.
- **The device** is tracked only with `passkeyResolvers({ auth, device: true })`
  (or the device cookie's attributes), and needs `janus({ devices })`: a visitor
  without the cookie is a new device (`newDevice`, `user.newDeviceSignedIn`) and gets
  the cookie. Without `device` nothing is tracked, as `socialSignInComplete`.
- **Attempts**: the challenge's five are shared with the TOTP code. A wrong
  assertion is `CODE_INVALID`, 401, with `attemptsLeft`; the fifth spends the
  challenge (a later call is `TOKEN_SPENT` or `TOKEN_UNKNOWN`).

Several user types: pass `type` (`passkeyResolvers({ auth, type: 'staff' })`),
which reads `auth.staff.passkeys` and limits every field to that type's users.

## Step-up with a passkey

`@softistx/janus-graphql` declares no step-up mutations: [yours](step-up.md)
call the core's two methods, with the same `rethrown` handling:

```ts
// StepUpByPasskey: { via: 'passkey', challenge, options, expiresAt, user }
const issued = await auth.stepUp.request(user, { via: 'passkey' });
// answer { challenge: issued.challenge, options: JSON.stringify(issued.options) }

// the page sends back the challenge and the assertion as a JSON string
const session = await auth.stepUp.confirmPasskey(
	request,                // the request that presents the session
	challenge,
	JSON.parse(assertion),  // what navigator.credentials.get produced
);
```

## Errors

Every refusal of the core goes through `janusMaskError()`:

| `extensions.code` | Status | When |
| --- | --- | --- |
| `PASSKEY_INVALID` | 400 | the response does not verify, or the name is not 1 to 100 characters (`extensions.field: 'name'`). The challenge of a failed verification stays spent |
| `PASSKEY_TAKEN` | 409 | the credential is already registered |
| `PASSKEY_LIMIT` | 409 | the user holds the maximum (`extensions.maxActive`) |
| `SECOND_FACTOR_NOT_ENROLLED` | 409 | options asked for a user whose TOTP is not active |
| `STEP_UP_REQUIRED` | 403 | `registerPasskey` or `removePasskey` on a stale session |
| `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` | 4xx | the registration or sign-in challenge |
| `CODE_INVALID` | 401 | a sign-in assertion that does not verify (`attemptsLeft`) |
| `BAD_USER_INPUT` | 400 | `response` or `assertion` is not JSON |

The verifier's `reason` never reaches the client.

Related: [social sign-in](social.md), [the step-up over GraphQL](step-up.md), [errors](errors.md).
