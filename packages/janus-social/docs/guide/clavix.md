# Sign in with Clavix

This page is for adding "Sign in with Clavix" to an application that keeps `@softistx/janus` for its own
users and sessions: the wiring, what the preset fixes for you, how the e-mail is trusted, and how to skip your
own second-factor challenge when Clavix already asked for one.

`clavixProvider` is `oidcStepUp`'s engine (see [OIDC with step-up](oidc-step-up.md)) with what Clavix asks of a
client already set. You give the issuer, the client, the secret's file and the callback.

```ts
import { clavixProvider } from '@softistx/janus-social';

export const clavix = clavixProvider({
	issuer: 'https://acme.clavix.example.com', // yours: your Clavix tenant's issuer
	clientId: 'your-client-id', // yours: from the client you registered
	clientSecretFile: '/run/secrets/clavix_client_secret', // yours: a file, mode 0400 or 0600
	redirectUri: 'https://app.example.com/auth/clavix/callback', // yours: the route that calls social.complete
});
```

## Wiring

Put it under `social.providers` of your user type, and write the two routes of the core's flow
(see the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)).

```ts
import { janus } from '@softistx/janus';
import { clavixProvider } from '@softistx/janus-social';

/** A setting read when the server starts: fail there, not at the first sign-in. */
function need(name: string): string {
	const value = process.env[name];
	if (value === undefined || value === '') throw new Error(`${name} is not set`);
	return value;
}

export const auth = janus({
	// user, password, store, hasher: as in your application
	social: {
		providers: {
			clavix: clavixProvider({
				issuer: need('CLAVIX_ISSUER'), // yours
				clientId: need('CLAVIX_CLIENT_ID'), // yours
				clientSecretFile: need('CLAVIX_CLIENT_SECRET_FILE'), // yours: the file's path, not the secret
				redirectUri: 'https://app.example.com/auth/clavix/callback', // yours
				trustProviderMfa: true, // optional: see "Skipping your second factor"
			}),
		},
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});
```

The sign-in route starts the flow, the callback route completes it. The snippets below are schematic: `request`
is your framework's request, and `flowFrom` stands for reading the flow cookie, whose name is
`auth.social.cookie.name` (see the core guide).

```ts
// GET /auth/clavix: send the visitor to Clavix
const start = await auth.social.start({ provider: 'clavix', returnTo: '/dashboard' });
// 302 to start.url, with the header set-cookie: start.setCookie

// GET /auth/clavix/callback: back from Clavix
const flow = flowFrom(request); // the flow cookie's value
const done = await auth.social.complete({
	callback: new URL(request.url).searchParams,
	flow,
});
// done.status === 'signedIn': send done.token in the session cookie
// done.status === 'secondFactor': the core's own challenge is still asked (see below)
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
  its owner can access: mode `0600` or `0400`, owned by the user the process runs as. A group or other bit
  (`0640`, `0644`) is a `TypeError`; the mode and owner are not checked on Windows. A symbolic link is followed,
  so the target is the file checked. Trailing whitespace is dropped, and an empty file is refused. A rotated
  secret needs a restart.

```sh
install -m 600 /dev/null /run/secrets/clavix_client_secret
printf '%s' "$CLAVIX_SECRET" > /run/secrets/clavix_client_secret
```

In Docker Compose, mount the secret with the application's user as owner and a mode only it can read:

```yaml
services:
  app:
    secrets:
      - source: clavix_client_secret
        target: clavix_client_secret
        uid: '10001' # the user the application runs as
        mode: 0400
secrets:
  clavix_client_secret:
    file: ./secrets/clavix_client_secret
```

In Kubernetes, mount the Secret with `defaultMode: 0400` and a `runAsUser` that owns it (`fsGroup` would add a
group bit, which is refused):

```yaml
securityContext:
  runAsUser: 10001
volumes:
  - name: clavix
    secret:
      secretName: clavix-client
      defaultMode: 0400
```

## The identity and the e-mail

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` when absent |
| `emailVerified` | `true` only when the `email_verified` claim is `true` |
| `name`, `picture` | the `name` and `picture` claims, when present |

**An e-mail Clavix does not vouch for is handed to the core as unverified.** When `email_verified` is not
`true`, the identity carries `emailVerified: false` and the core's own rules decide: a sign-up or a first link
by that address is refused with `EMAIL_UNVERIFIED` (or `EMAIL_NOT_VERIFIED_FOR_LINK` for an existing user), and an
unverified address can never link to, or sign up as, an existing user. A token with no `email` at all still
signs in, with `email: null`, and links by `sub` only. See the core guide's "linking".

## Skipping your second factor

With `trustProviderMfa: true`, the preset verifies the ID token's signature against the issuer's keys (a token
signed by anyone else is refused as a `PROVIDER_ERROR`) and reads the second factor from it:

| ID token | Session `amr` |
| --- | --- |
| `acr: 'urn:clavix:acr:mfa'` | `fed`, `mfa` |
| `acr: 'phr'` (a user-verified passkey) | `fed`, `mfa`, `hwk`, `user` |
| `amr` holds `mfa` | `fed`, `mfa` |
| `acr: 'urn:clavix:acr:1fa'`, or an `amr` of `otp` alone | `fed` |

A lone `otp` is one factor and grants nothing: Clavix reports an e-mailed code as `email`, and an `otp` on its
own is a first factor. Nothing else in the token, and nothing in the request, can add to this: the mapping is
fixed in the preset and is the issuer's signed word, so turn it on only for a Clavix whose operators you trust.

The provider also sets `satisfiesSecondFactor` (see the
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md#skipping-the-second-factor-on-a-providers-word)):
when the session's `amr` is multi-factor, `social.complete` signs a user who has an active second factor in with
no challenge. A sign-in whose token shows one factor only is still challenged, and so is every sign-in with
`trustProviderMfa` off.

```ts
const done = await auth.social.complete({ callback, flow });
// 'signedIn' for a Clavix mfa sign-in; 'secondFactor' (the core's challenge) otherwise
```

To make Clavix ask for it, start the flow with the level you need; the core then refuses the sign-in
(`SOCIAL_STEP_UP_UNMET`) unless the ID token proves it:

```ts
await auth.social.start({
	provider: 'clavix',
	stepUp: { acrValues: ['urn:clavix:acr:mfa'] },
});
```

**It trusts the issuer's signed word that a second factor happened, not that it was recent.** Pair it with
`stepUp: { maxAge: 300 }` when the factor must be fresh.

If a sign-in still meets your second factor, see
[troubleshooting](../troubleshooting.md#clavixprovider-signed-in-but-the-application-still-asks-for-a-second-factor).

## Linking an account

The first sign-in creates or links the user by the rules of the core's `social` configuration (`signUp`,
`unverifiedHolder`). The core links by a verified e-mail only, and an unverified one never reaches that step. See the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).

## Errors

See [troubleshooting](../troubleshooting.md#clavixprovider-clientsecretfile-must-): the secret file's
`TypeError`s, the pushed request and DPoP refusals (the same entries as for `oidcProvider`), the ID token's refusals (an
unverified e-mail among them), and a second factor your application still asks for.
