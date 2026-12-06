# OIDC with step-up

This page is for signing in with an OpenID Connect tenant that enforces a step-up: the wiring, what identity you
get, and how to require a level of assurance or a recent authentication.

```ts
import { oidcStepUp } from '@softistx/janus-social';

export const provider = oidcStepUp({
	issuer: 'https://login.example.com', // yours: your OpenID Connect tenant's issuer
	clientId: process.env.OIDC_CLIENT_ID!, // yours: from the client you registered
	clientSecret: process.env.OIDC_CLIENT_SECRET!, // yours
	redirectUri: 'https://app.example.com/auth/oidc/callback', // yours: the route that calls social.complete
});
```

Put it under `social.providers` of your user type (`providers: { oidcStepUp: provider }`)
as in the [README](../../README.md). Register `redirectUri` with the tenant
byte for byte (scheme, case, trailing slash).

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `issuer` | `string` | required | The tenant's issuer, `https` only |
| `clientId` | `string` | required | The client's id |
| `clientSecret` | `string` | required | Its secret |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `acrValues` | `string[]` | absent | Non-empty. Asked for, and the ID token's `acr` must be one of them |
| `maxAge` | `number` | absent | Non-negative integer seconds. Asked for, and the ID token's `auth_time` must be no older |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to the tenant |
| `timeout` | `number` | `10000` | Milliseconds each request may take |

```ts
interface OidcStepUpOptions extends ProviderCredentials {
	readonly issuer: string;
	readonly acrValues?: readonly string[];
	readonly maxAge?: number;
}
```

## The identity

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` when absent |
| `emailVerified` | `email_verified` is `true` (a boolean or the string `"true"`) |
| `name`, `picture` | the `name` and `picture` claims, when present |
| `givenName`, `familyName`, `locale` | the `given_name`, `family_name` and `locale` claims, trimmed, when present and not blank |

The scopes asked for are `openid email profile`. The tenant is read through
OpenID Connect: its discovery document is fetched on first use and kept (a
failure is not kept). The ID token's `iss`, `aud`, `exp` and `nonce` are checked.

## Step-up

```ts
import { oidcStepUp } from '@softistx/janus-social';

export const strong = oidcStepUp({
	issuer: 'https://login.example.com', // yours
	clientId: process.env.OIDC_CLIENT_ID!,
	clientSecret: process.env.OIDC_CLIENT_SECRET!,
	redirectUri: 'https://app.example.com/auth/oidc/callback',
	acrValues: ['urn:example:mfa'], // yours: the values your tenant defines
	maxAge: 300, // the visitor authenticated within the last 5 minutes
});
```

`acrValues` adds `acr_values=urn:example:mfa` (several values are space-joined)
and `maxAge` adds `max_age=300` to the authorization URL. Those parameters are
hints the visitor can edit, so the ID token is what is trusted. The sign-in is
refused with `SOCIAL_STEP_UP_UNMET` (403) when:

- `acrValues` is set and the token's `acr` is missing or not one of the values;
- `maxAge` is set and `auth_time` is missing, not a number, or older than
  `maxAge` seconds plus 60 s before the server's clock at the exchange, or more
  than 60 s in the future (the tolerance for clock skew, in both directions,
  compared in milliseconds: `maxAge: 0` means roughly the last minute).

Before 0.5.0 this refusal was `PROVIDER_ERROR` with `reason: 'refused'`; code that caught that for a failed
step-up catches `SOCIAL_STEP_UP_UNMET` now.

## One sign-in at a time

The fixed step-up above applies to every sign-in through that provider. To ask for more on **one**
sign-in (a sensitive action, a recent re-authentication), pass `stepUp` to `social.start` or
`social.link` (see the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)):

```ts
const start = await auth.social.start({
	provider: 'oidcStepUp',
	stepUp: { acrValues: ['urn:example:mfa'], maxAge: 300 }, // yours: the values your tenant defines
});
```

`oidcStepUp` and `oidcProvider` both support it (`supportsStepUp: true`): they send the request as
`acr_values` and `max_age` (inside the pushed request too, when PAR is on), and report the ID token's
`acr` and `auth_time` so the core can check them. **The core does the checking**, on its own clock, and
answers `SOCIAL_STEP_UP_UNMET` when the proof is missing.

With `oidcStepUp`'s fixed values **both hold**: the URL sends the `acr_values` the fixed list and the
request share (in the request's order) and the smaller `max_age`. When they share no value, `start`
fails (a `PROVIDER_ERROR` with `reason: 'refused'`, never naming the values) rather than send a request
nothing could satisfy. A request weaker than the fixed values is never sent alone.

`google()` and `microsoft()` do **not** support it (`supportsStepUp: false`): neither honours
`acr_values` (Google ignores it; Microsoft answers its own `acrs` values), so `start` refuses
a step-up flow with a `TypeError` before any token. `github()` and `oauth2Provider()` do not either.

## Mapping the tenant's proof into the session

`federatedAmr` (also on `oidcProvider`) maps the ID token's `acr` and `amr`
claims into the session's `amr`:

```ts
oidcStepUp({ ...credentials, federatedAmr: { acr: { 'urn:example:mfa': ['mfa'] } } });
```

The identity carries the token's `amr` (at most 16 short strings; a malformed
claim is left out). Only the mapped values count, and only methods of RFC 8176;
see the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).
Connections read from storage (`oidcConnections`'s `resolve`) take no mapping: a tenant's
record never grants a method.

## Traps

- The tenant must return `acr` and `auth_time` in the ID token. When it does
  not, every sign-in that asks for them is refused (`SOCIAL_STEP_UP_UNMET`): drop the option, or configure the tenant.
- `acr_values` is only a request: a tenant may ignore it and sign the visitor in
  anyway, which is why the ID token's `acr` is checked and a missing one is a refusal.
- An empty `acrValues`, or a `maxAge` that is negative or fractional, is a
  `TypeError` at wiring; so is an `issuer` that is not `https`.
- An account is one link per instance, like any provider: see the
  [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).

More in [troubleshooting](../troubleshooting.md).
