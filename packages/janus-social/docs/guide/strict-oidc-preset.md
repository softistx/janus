# A strict OpenID Connect preset (PAR and DPoP)

This page is for adding "Sign in with Clavix" to an application that keeps `@softistx/janus` for its own
users and sessions: the wiring, what the preset fixes for you, how the e-mail is trusted, and how to skip your
own second-factor step when Clavix already asked for one.

`clavixProvider` is `oidcStepUp`'s engine (see [OIDC with step-up](oidc-step-up.md)) with what Clavix asks of a
client already set. You give the issuer, the client, the secret's file and the callback.

```ts
import { clavixProvider } from '@softistx/janus-social';

export const clavix = clavixProvider({
	issuer: 'https://acme.clavix.example.com', // yours: your Clavix tenant's issuer
	clientId: process.env.CLAVIX_CLIENT_ID!, // yours: from the client you registered
	clientSecretFile: '/run/secrets/clavix_client_secret', // yours: a file, mode 0600
	redirectUri: 'https://app.example.com/auth/clavix/callback', // yours: the route that calls social.complete
});
```

## Wiring

Put it under `social.providers` of your user type, and write the two routes of the core's flow
(see the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)).

```ts
import { janus } from '@softistx/janus';
import { clavixProvider } from '@softistx/janus-social';

export const auth = janus({
	// user, password, store, hasher: as in your application
	social: {
		providers: {
			clavix: clavixProvider({
				issuer: process.env.CLAVIX_ISSUER!, // yours
				clientId: process.env.CLAVIX_CLIENT_ID!, // yours
				clientSecretFile: process.env.CLAVIX_CLIENT_SECRET_FILE!, // yours: the file's path, not the secret
				redirectUri: 'https://app.example.com/auth/clavix/callback', // yours
				trustProviderMfa: true, // optional: see "Skipping your second factor"
			}),
		},
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});
```

The sign-in route starts the flow, the callback route completes it:

```ts
// GET /auth/clavix: send the visitor to Clavix
const start = await auth.social.start({ provider: 'clavix', returnTo: '/dashboard' });
// 302 to start.url, with the header set-cookie: start.setCookie

// GET /auth/clavix/callback: back from Clavix
const done = await auth.social.complete({
	callback: new URL(request.url).searchParams,
	flow, // the cookie's value
});
// done.status === 'signedIn': send done.token in the session cookie
```

Register `redirectUri` with Clavix byte for byte (scheme, case, trailing slash).

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `issuer` | `string` | required | The tenant's issuer, `https` only |
| `clientId` | `string` | required | The client's id |
| `clientSecretFile` | `string` | required | Path of the file holding the client secret |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `scopes` | `string[]` | `['openid', 'email', 'profile']` | Scopes to ask for; `openid` is always added |
| `trustProviderMfa` | `boolean` | `false` | Record `mfa` in the session's `amr` when Clavix reports a second factor |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to Clavix |
| `timeout` | `number` | `10000` | Milliseconds each request may take |

There is no `clientSecret` option: a secret is never an option value, so it does not sit in your config, your
environment dump or a log line.

## What is fixed

- **Pushed authorization requests, always** (RFC 9126). The authorization request goes to Clavix's
  `pushed_authorization_request_endpoint`, and the visitor's URL carries only `client_id` and `request_uri`. A
  tenant that lists no such endpoint is a `PROVIDER_ERROR`. See [PAR and DPoP](par-dpop.md#pushed-authorization-requests).
- **DPoP on the token request** (RFC 9449). A fresh, non-extractable ES256 key per sign-in, one retry with the
  server's nonce on `use_dpop_nonce`, and a Bearer answer refused. See [PAR and DPoP](par-dpop.md#dpop).
- **`https`**. The issuer must be an `https` URL, with no exception: this package has no option to allow
  insecure requests, and Clavix's endpoints carry your secret. The callback may be `http` on `localhost` while
  you develop. For a Clavix on your own machine, put a TLS-terminating proxy in front of it.
- **The secret comes from a file.** It is read once, when `clavixProvider()` runs, from a regular file that only
  its owner can access (`chmod 600`; group or others holding any permission bit is a `TypeError`; the bits are not
  checked on Windows). Trailing whitespace is dropped, and an empty file is refused. A rotated secret needs a
  restart.

```sh
install -m 600 /dev/null /run/secrets/clavix_client_secret
printf '%s' "$CLAVIX_SECRET" > /run/secrets/clavix_client_secret
```

## The identity and the e-mail

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` when absent |
| `emailVerified` | always `true` when there is an `email` (see below) |
| `name`, `picture` | the `name` and `picture` claims, when present |

**An e-mail Clavix does not vouch for refuses the sign-in.** When the ID token has an `email` and its
`email_verified` is not `true`, the sign-in fails as a `PROVIDER_ERROR` (`reason: 'refused'`, at the step "the ID
token") and nothing reaches the core: an unverified address can never link to, or sign up as, an existing user.
A token with no `email` at all still signs in, with `email: null`, and links by `sub` only. The core's own
rules for linking then apply (see the core guide's "linking").

## Skipping your second factor

With `trustProviderMfa: true`, an ID token that shows a second factor records `mfa` in the session's `amr`:

| ID token | Session `amr` |
| --- | --- |
| `acr: 'urn:clavix:acr:mfa'` | `fed`, `mfa` |
| `acr: 'phr'` (a user-verified passkey) | `fed`, `mfa`, `hwk`, `user` |
| `amr` holds `mfa` | `fed`, `mfa` |
| `acr: 'urn:clavix:acr:1fa'`, or an `amr` of `otp` alone | `fed` |

A lone `otp` grants nothing: Clavix also reports it for an e-mailed first-factor code. Nothing else in the
token, and nothing in the request, can add to this: the mapping is fixed in the preset and is the issuer's word,
so turn it on only for a Clavix whose operators you trust.

The core never skips a second-factor step by itself. Your application does, after the callback, by reading the
session's `amr`:

```ts
import { isMultiFactor } from '@softistx/janus';

const done = await auth.social.complete({ callback, flow });
if (done.status === 'signedIn') {
	const needsOwnTotp = !isMultiFactor(done.session); // false when Clavix already asked for a second factor
}
```

To make Clavix ask for it, start the flow with the level you need; the core then refuses the sign-in
(`SOCIAL_STEP_UP_UNMET`) unless the ID token proves it:

```ts
await auth.social.start({
	provider: 'clavix',
	stepUp: { acrValues: ['urn:clavix:acr:mfa'] },
});
```

With `trustProviderMfa` off (the default), `mfa` is never recorded and your own step always runs.

## Linking an account

The first sign-in creates or links the user by the rules of the core's `social` configuration (`signUp`,
`unverifiedHolder`). Because the preset refuses an unverified e-mail, the address the core sees is always one
Clavix verified. See the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).

## Errors

See [troubleshooting](../troubleshooting.md#clavixprovider-clientsecretfile-must-): the secret file's
`TypeError`s, the pushed request and DPoP refusals (the same entries as for `oidcProvider`), the unverified
e-mail, and a second factor your application still asks for.
