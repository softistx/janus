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
refused with `PROVIDER_ERROR` (`reason: 'refused'`) at "the ID token" when:

- `acrValues` is set and the token's `acr` is missing or not one of the values;
- `maxAge` is set and `auth_time` is missing, not a number, or older than
  `maxAge` whole seconds before the server's clock at the exchange, or more
  than 60 seconds in the future (the tolerance for clock skew).

The step-up is fixed for the provider. Asking for it on one sign-in only is not planned ([#643](https://github.com/softistx/nxgt-janus/issues/643)): build one provider per requirement (for example `strong` beside `provider`) and put each under its own key in `social.providers`.

## Deprecated

`clavix` and `ClavixOptions` are deprecated aliases of `oidcStepUp` and `OidcStepUpOptions`: the same function and type. Wiring errors now read `oidcStepUp: …`.

## Traps

- The tenant must return `acr` and `auth_time` in the ID token. When it does
  not, every sign-in is refused: drop the option, or configure the tenant.
- An empty `acrValues`, or a `maxAge` that is negative or fractional, is a
  `TypeError` at wiring; so is an `issuer` that is not `https`.
- An account is one link per instance, like any provider: see the
  [core guide](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus/docs/guide/social.md).

More in [troubleshooting](../troubleshooting.md).
