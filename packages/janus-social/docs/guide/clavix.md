# Sign in with your OpenID provider

This page is for adding "Sign in with your OpenID provider" to an application that keeps `@softistx/janus` for its own
users and sessions: the wiring, what the preset fixes for you, how the e-mail is trusted, and the callback.
It also shows how to skip your own second-factor challenge when the provider already asked for one.

`clavixProvider` is `oidcStepUp`'s engine (see [OIDC with step-up](oidc-step-up.md)) with what the provider asks of a
client already set. You give the issuer, the client, the secret's file and the callback.

```ts
import { clavixProvider } from '@softistx/janus-social';

export const idp = clavixProvider({
	issuer: 'https://idp.example.com', // yours: your provider tenant's issuer
	clientId: 'your-client-id', // yours: from the client you registered
	clientSecretFile: '/run/secrets/idp_client_secret', // yours: a file, mode 0400 or 0600
	redirectUri: 'https://app.example.com/auth/idp/callback', // yours: the route that calls social.complete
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
			idp: clavixProvider({
				issuer: need('OIDC_ISSUER'), // yours
				clientId: need('OIDC_CLIENT_ID'), // yours
				clientSecretFile: need('OIDC_CLIENT_SECRET_FILE'), // yours: the file's path, not the secret
				redirectUri: 'https://app.example.com/auth/idp/callback', // yours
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
// GET /auth/idp: send the visitor to the provider
const start = await auth.social.start({ provider: 'idp', returnTo: '/dashboard' });
// 302 to start.url, with the header set-cookie: start.setCookie

// GET /auth/idp/callback: back from the provider
const flow = flowFrom(request); // the flow cookie's value
const done = await auth.social.complete({
	callback: new URL(request.url).searchParams,
	flow,
});
// done.status === 'signedIn': send done.token in the session cookie
// done.status === 'secondFactor': the core's own challenge is still asked (see below)
```

Register `redirectUri` with the provider byte for byte (scheme, case, trailing slash).

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `issuer` | `string` | required | The tenant's issuer, `https` only |
| `clientId` | `string` | required | The client's id |
| `clientSecretFile` | `string` | required | Path of the file holding the client secret |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `scopes` | `string[]` | `['openid', 'email', 'profile']` | Scopes to ask for; `openid` is always added |
| `trustProviderMfa` | `boolean` | `false` | Record `mfa` in the session's `amr` when the provider reports a recent second factor |
| `mfaMaxAge` | `number` | `43200` | With `trustProviderMfa`: seconds since the visitor authenticated (sent as `max_age`) for the second factor to count |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to the provider |
| `timeout` | `number` | `10000` | Milliseconds each request may take |

There is no `clientSecret` option: a secret is never an option value, so it does not sit in your config, your
environment dump or a log line.

## What is fixed

- **Pushed authorization requests, always** (RFC 9126). The authorization request goes to the provider's
  `pushed_authorization_request_endpoint`, and the visitor's URL carries only `client_id` and `request_uri`. A
  tenant that lists no such endpoint is a `PROVIDER_ERROR`. See [PAR and DPoP](par-dpop.md#pushed-authorization-requests).
- **DPoP on the token request** (RFC 9449). A fresh, non-extractable ES256 key per sign-in, one retry with the
  server's nonce on `use_dpop_nonce`, and a Bearer answer refused. See [PAR and DPoP](par-dpop.md#dpop).
- **`https`**. The issuer must be an `https` URL, with no exception: this package has no option to allow
  insecure requests, and the provider's endpoints carry your secret. The callback may be `http` on `localhost` while
  you develop. For a provider on your own machine, put a TLS-terminating proxy in front of it.
- **The secret comes from a file.** It is read once, when `clavixProvider()` runs, from a regular file that only
  its owner can access: mode `0600` or `0400`, owned by the user the process runs as. A group or other bit
  (`0640`, `0644`) is a `TypeError`; the mode and owner are not checked on Windows. A symbolic link is followed,
  so the target is the file checked. Trailing whitespace is dropped, and an empty file is refused. A rotated
  secret needs a restart.

```sh
install -m 600 /dev/null /run/secrets/idp_client_secret
printf '%s' "$OIDC_SECRET" > /run/secrets/idp_client_secret
```

In Docker Compose, a file secret keeps the host file's owner and mode (only Swarm lets a secret set its `uid` and
`mode`), so give the file to the container's user on the host, then mount it:

```sh
# once, on the host: copy the secret (kept in ./idp_client_secret.src)
# so the file belongs to the container's user and only it can read it
mkdir -p ./secrets
sudo install -m 0400 -o 10001 ./idp_client_secret.src ./secrets/idp_client_secret
rm ./idp_client_secret.src
```

```yaml
services:
  app:
    user: '10001' # the user the application runs as
    secrets:
      - idp_client_secret
secrets:
  idp_client_secret:
    file: ./secrets/idp_client_secret
```

Set `clientSecretFile` to `/run/secrets/idp_client_secret`.

The `install` step needs a Linux Docker engine: Docker Desktop on macOS shows a mounted secret as owned by root (uid 0)
whatever the host's owner, so the owner check cannot pass in a container there. Run the application on the host
while you develop.

In Kubernetes, a Secret volume belongs to root and `fsGroup` adds a group bit, so the check cannot pass on the
mounted file. Copy it with an init container into an in-memory `emptyDir` as a `0400` file owned by the
application's user, and read that copy (fragments of the pod spec):

```yaml
initContainers:
  - name: idp-secret
    image: busybox:1.37
    command:
      - sh
      - -c
      - install -m 0400 -o 10001 /in/idp_client_secret /run/idp/idp_client_secret
    securityContext:
      runAsUser: 0 # only to give the copy to the application's user
    volumeMounts:
      - { name: idp-in, mountPath: /in, readOnly: true }
      - { name: idp, mountPath: /run/idp }
containers:
  - name: app
    securityContext:
      runAsUser: 10001
    volumeMounts:
      - { name: idp, mountPath: /run/idp, readOnly: true }
volumes:
  - name: idp-in
    secret:
      secretName: idp-client
  - name: idp
    emptyDir:
      medium: Memory
```

Set `clientSecretFile` to `/run/idp/idp_client_secret`.

The init container's `runAsUser: 0` needs a namespace that does not enforce
`runAsNonRoot`.

## The identity and the e-mail

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` when absent |
| `emailVerified` | `true` only when the `email_verified` claim is `true` |
| `name`, `picture` | the `name` and `picture` claims, when present. `picture` needs the `profile` scope (a default) and is **per tenant**: `https://<tenant>.idp.example.com/media/avatar/<key>`, a new URL for a new photo, absent when the user has none. The core hands a valid `https:` one to your application as `profile.picture`; it never downloads it: see [the provider's picture as the user's avatar](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/avatars.md#use-the-providers-picture-as-the-users-avatar) |

**An e-mail the provider does not vouch for is handed to the core as unverified.** When `email_verified` is not
`true`, the identity carries `emailVerified: false` and the core's own rules decide: a sign-up or a first link
by that address is refused with `EMAIL_UNVERIFIED` (or `EMAIL_NOT_VERIFIED_FOR_LINK` for an existing user), and an
unverified address can never link to, or sign up as, an existing user. A token with no `email` at all still
signs in, with `email: null`, and links by `sub` only. See the core guide's "linking".

## Skipping your second factor

With `trustProviderMfa: true`, the preset sends `max_age` (`mfaMaxAge`), verifies the ID token's signature against
the issuer's keys (a token signed by anyone else, with an `alg` other than ES256 or EdDSA, with an `azp`
that is not your client or an `iat` in the future, is refused as a `PROVIDER_ERROR`) and reads the second factor
from it:

| ID token | Session `amr` |
| --- | --- |
| `acr: 'urn:clavix:acr:mfa'` | `fed`, `mfa` |
| `acr: 'phr'` (a user-verified passkey) | `fed`, `mfa`, `hwk`, `user` |
| `amr` holds `mfa` | `fed`, `mfa` |
| `acr: 'urn:clavix:acr:1fa'`, or an `amr` of `otp` alone | `fed` |

A lone `otp` is one factor and grants nothing: the provider reports an e-mailed code as `email`, and an `otp` on its
own is a first factor. Nothing else in the token, and nothing in the request, can add to this: the mapping is
fixed in the preset and is the issuer's signed word, so turn it on only for a provider whose operators you trust.

The mapping holds only when the token's `auth_time` is present and within `mfaMaxAge` seconds (`43200`, 12 hours,
by default; it is also sent to the provider as `max_age`). A stale or undated proof is not refused: the user simply meets
your own second factor, as if `trustProviderMfa` were off.

The provider also sets `satisfiesSecondFactor` (see the
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md#skipping-the-second-factor-on-a-providers-word)):
when the session's `amr` is multi-factor, `social.complete` signs a user who has an active second factor in with
no challenge, **through a link that already exists**. The first link by e-mail is always challenged: the provider's word
about its own user does not prove that this holder of the e-mail owns the application's account. A sign-in whose
token shows one factor only is still challenged, and so is every sign-in with `trustProviderMfa` off.

An existing link counts: a link made before the user enrolled a second factor keeps skipping it once
`trustProviderMfa` vouches for the sign-in.

With `trustProviderMfa` off the ID token's signature is not checked (the code flow runs over TLS, by design), and
the token's `acr` and `amr` are ignored.

```ts
const done = await auth.social.complete({ callback, flow });
// 'signedIn' for a provider mfa sign-in; 'secondFactor' (the core's challenge) otherwise
```

To make the provider ask for it, start the flow with the level you need; the core then refuses the sign-in
(`SOCIAL_STEP_UP_UNMET`) unless the ID token proves it:

```ts
await auth.social.start({
	provider: 'idp',
	stepUp: { acrValues: ['urn:clavix:acr:mfa'] },
});
```

**It trusts the issuer's signed word that a second factor happened, within `mfaMaxAge`.** Lower `mfaMaxAge` when
the factor must be fresher, or pair it with `stepUp: { maxAge: 300 }` to refuse the sign-in itself unless it is.

**Why no `dpop_jkt` on the authorization request.** A confidential client already proves itself at the token
endpoint with its secret, and the request is pushed and bound by PKCE; binding the code to the DPoP key as well
(RFC 9449 §10) adds nothing here.

If a sign-in still meets your second factor, see
[troubleshooting](../troubleshooting.md#second-factor-still-asked-after-a-provider-sign-in).

## Linking an account

The first sign-in creates or links the user by the rules of the core's `social` configuration (`signUp`,
`unverifiedHolder`). See the
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).

## Errors

See [troubleshooting](../troubleshooting.md#clavixprovider-clientsecretfile-): the secret file's
`TypeError`s, the pushed request and DPoP refusals (the same entries as for `oidcProvider`), the ID token's refusals (an
unverified e-mail among them), and a second factor your application still asks for.
