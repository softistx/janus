# Google

This page is for signing in with Google: the OAuth client to create, the
wiring, what identity you get, and how to keep sign-in to one Workspace domain.

```ts
import { google } from '@softistx/janus-social';

export const provider = google({
	clientId: process.env.GOOGLE_CLIENT_ID!, // yours: from the OAuth client
	clientSecret: process.env.GOOGLE_CLIENT_SECRET!, // yours
	redirectUri: 'https://app.example.com/auth/google/callback', // yours: the route that calls social.complete
});
```

Put it under `social.providers` of your user type (`providers: { google: provider }`)
as in the [README](../../README.md).

## Register the app

1. In the [Google Cloud console](https://console.cloud.google.com/), pick or
   create a project.
2. Open **Google Auth Platform** (the successor of **APIs & Services > OAuth
   consent screen**) and set it up: **Branding** (app name, support e-mail) and
   **Audience**. **Internal** limits sign-in to your Workspace; **External**
   allows any Google account, and an app left in "Testing" only admits the test
   users you list.
3. Go to **Google Auth Platform > Clients > Create client** and pick the
   application type **Web application**.
4. Under **Authorized redirect URIs**, add your redirect URI. It must equal
   `redirectUri` byte for byte (scheme, case, trailing slash). For development add
   `http://localhost:3000/auth/google/callback` (Google exempts localhost URIs from
   HTTPS, and this package allows `http` on a loopback host). Other URIs must be
   `https`, with no wildcard and no raw IP address.
5. **Create**, then copy the **Client ID** and the **Client secret**. Google shows
   the secret at creation (it also offers a `client_secret.json` download), so
   store it then. The scopes asked for are `openid email profile`.

Reference: [Using OAuth 2.0 for web server applications](https://developers.google.com/identity/protocols/oauth2/web-server),
[OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect),
[Manage OAuth clients](https://support.google.com/cloud/answer/15549257).

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `clientId` | `string` | required | The OAuth client's id |
| `clientSecret` | `string` | this or `clientSecretFile` | Its secret |
| `clientSecretFile` | `string` | this or `clientSecret` | The path of a file holding the secret, read once at wiring: mode `0400` or `0600`, owned by the process's user. Never both |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `hostedDomain` | `string` | absent | Only accounts of this Workspace domain |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to Google |

```ts
interface GoogleOptions extends ProviderCredentials {
	readonly hostedDomain?: string;
}
```

## The identity

| Field | From |
| --- | --- |
| `accountId` | the ID token's `sub` |
| `email` | the `email` claim, or `null` when absent |
| `emailVerified` | `email_verified` is `true` (a boolean or the string `"true"`) |
| `name`, `picture` | the `name` and `picture` claims, when present |

Google is read through OpenID Connect: its discovery document at
`https://accounts.google.com` is fetched on first use and kept (a failure is not
kept). The ID token's `iss`, `aud`, `exp` and `nonce` are checked; its signature
is not, for the direct TLS exchange (OpenID Connect Core 3.1.3.7).

## One Workspace domain

```ts
import { google } from '@softistx/janus-social';

export const clinicStaff = google({
	clientId: process.env.GOOGLE_CLIENT_ID!,
	clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
	redirectUri: 'https://app.example.com/auth/google/callback',
	hostedDomain: 'example.com', // yours: the Workspace domain
});
```

`hostedDomain` adds `hd=example.com` to the authorization URL, which only
narrows Google's account chooser: the visitor can edit it. What is trusted is
the ID token's `hd` claim, and a sign-in whose `hd` is another domain (or
absent, as for a personal `@gmail.com` account) is refused with `PROVIDER_ERROR`
at "the ID token". An empty `hostedDomain`, or a value that is not a bare domain (`acme`, an e-mail address, a URL), is a `TypeError` at wiring.

## Traps

- A Google account is one link per instance. The same Google account cannot be a
  customer's and an admin's sign-in at once: see the
  [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).
- `redirect_uri_mismatch` on Google's own page is the registration and
  `redirectUri` differing: scheme, host, port, path, trailing slash.
- An address without `email_verified` is not linked to a user that holds it, and
  does not create one: see `EMAIL_NOT_VERIFIED_FOR_LINK` and `EMAIL_UNVERIFIED` in the
  core's troubleshooting.

More in [troubleshooting](../troubleshooting.md).
