# Microsoft

This page is for signing in with the Microsoft identity platform (Microsoft
Entra ID): work and school accounts, personal accounts, or one organization
only. It covers the app registration, the tenant to choose, and the optional
claim that makes the e-mail count.

```ts
import { microsoft } from '@softistx/janus-social';

export const provider = microsoft({
	clientId: process.env.MICROSOFT_CLIENT_ID!, // yours: "Application (client) ID"
	clientSecret: process.env.MICROSOFT_CLIENT_SECRET!, // yours: the secret's Value
	redirectUri: 'https://app.example.com/auth/microsoft/callback', // yours: the route that calls social.complete
	tenant: 'organizations', // yours: see "Tenants"
});
```

## Register the app

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/) and go
   to **Identity > Applications > App registrations > New registration**.
2. Give it a **Name**. Under **Supported account types** pick the audience that
   matches the `tenant` you will use (see below).
3. Under **Redirect URI**, choose the platform **Web** and enter your redirect
   URI. It must equal `redirectUri` byte for byte. Add `http://localhost:3000/...`
   as a second one for development if you need it (**Authentication > Add a
   platform/URI**).
4. **Register.** On the **Overview** page copy **Application (client) ID**
   (`clientId`) and **Directory (tenant) ID** (a tenant id for `tenant`, if you
   want one organization).
5. **Certificates & secrets > Client secrets > New client secret.** Copy the
   **Value** now (not the *Secret ID*): it is shown once. Secrets expire; put the
   date in your calendar.
6. **Token configuration > Add optional claim**, token type **ID**, tick
   **`xms_edov`** (and **`email`** if you want it explicit), then **Add**. Accept
   the prompt to turn on the Microsoft Graph `email` permission if it appears.

Step 6 is not optional: see "The e-mail" below.

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `clientId` | `string` | required | Application (client) ID |
| `clientSecret` | `string` | required | The client secret's value |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `tenant` | `string` | `'common'` | Whose accounts may sign in |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to Microsoft |

```ts
interface MicrosoftOptions extends ProviderCredentials {
	readonly tenant?: string;
}
```

## Tenants

| `tenant` | Admits | Supported account types to pick at registration |
| --- | --- | --- |
| `'common'` (default) | Work, school and personal accounts | "Accounts in any organizational directory and personal Microsoft accounts" |
| `'organizations'` | Work and school accounts of any organization; a personal account is refused | "Accounts in any organizational directory" |
| `'consumers'` | Personal accounts only | "Personal Microsoft accounts only" |
| a tenant id, e.g. `'00000000-0000-0000-0000-000000000000'` | The accounts of that one organization | "Accounts in this organizational directory only" |
| a verified domain, e.g. `'example.com'` | Microsoft's endpoint for that tenant | as for a tenant id |

Anything else (an empty string, `'a/b'`) is a `TypeError` at wiring.

The package does not read Microsoft's discovery document: for `common`,
`organizations` and `consumers` it advertises the template issuer
`https://login.microsoftonline.com/{tenantid}/v2.0`, which no token's `iss` ever
equals. The endpoints are fixed instead, and the issuer is built from the
ID token's `tid` claim, then oauth4webapi checks `iss` against it. `consumers`,
`organizations` and a GUID are also checked against the `tid` (personal accounts
are tenant `9188040d-6c67-4c5b-b112-36a304b66dad`); a mismatch is a
`PROVIDER_ERROR` at "the ID token". A domain is not compared with `tid` by the
package: Microsoft's endpoint for that tenant is what limits it.

## The e-mail

The e-mail counts (`emailVerified: true`) only when the ID token's optional
`xms_edov` claim is `true`. Microsoft does not vouch for an address otherwise:
the `email` claim of a work account can be set by a tenant administrator to
anything. Without `xms_edov` in **Token configuration**, every Microsoft
sign-in has `emailVerified: false`, so:

- a stranger cannot sign up: `EMAIL_UNVERIFIED`;
- a user who holds the address is not linked by e-mail:
  `EMAIL_NOT_VERIFIED_FOR_LINK` (they sign in another way and link the account).

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` (the package never falls back to `preferred_username`, which the user can edit) |
| `emailVerified` | `xms_edov` is `true` |
| `name`, `picture` | the `name` and `picture` claims, when present |

**`sub` is pairwise per app registration.** The same person has a different
`sub` in another registration: if you register the app again (a new client id),
every link made with the old one no longer matches.

## A realistic wiring: staff of one organization

```ts
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { microsoft } from '@softistx/janus-social';
import { z } from 'zod';

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(), // tests only
	hasher: scryptHasher(),
	social: {
		providers: {
			microsoft: microsoft({
				clientId: process.env.MICROSOFT_CLIENT_ID!,
				clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
				redirectUri: 'https://app.example.com/auth/microsoft/callback',
				tenant: process.env.MICROSOFT_TENANT_ID!, // yours: Directory (tenant) ID
			}),
		},
		signUp: false, // nobody new: staff are created first, then link their account
	},
});
```

## Traps

- The secret's **Value**, not its *Secret ID*, is `clientSecret`; an expired
  secret fails at "the token request".
- `common` with an app registered for one organization only fails at
  Microsoft's own page (`AADSTS50194` and relatives): pick the registration's
  audience and `tenant` together.
- Work accounts whose tenant forbids the app need the administrator's consent;
  that is Microsoft's page, not an error of this package.

More in [troubleshooting](../troubleshooting.md).

## A domain as the tenant

`tenant: 'contoso.com'` is sent to Microsoft's endpoints, which restrict who may
sign in. This package cannot map a domain to a tenant id, so it does **not**
hold the ID token's `tid` to it, as it does for a tenant id, `consumers` and
`organizations`. Use the tenant id when you want the check on your side too.
