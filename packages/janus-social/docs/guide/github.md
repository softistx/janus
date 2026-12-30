# GitHub

This page is for signing in with GitHub: the app to register, the wiring, which
e-mail you get, and the case where you get none.

```ts
import { github } from '@softistx/janus-social';

export const provider = github({
	clientId: process.env.GITHUB_CLIENT_ID!, // yours: from the app
	clientSecret: process.env.GITHUB_CLIENT_SECRET!, // yours
	redirectUri: 'https://app.example.com/auth/github/callback', // yours: the route that calls social.complete
});
```

## Register the app

GitHub has two kinds; either works.

**An OAuth app.** Profile picture > **Settings > Developer settings > OAuth
apps > New OAuth App** (for an organization, the same path under the
organization's settings). Fill **Application name**, **Homepage URL** and
**Authorization callback URL**: the callback URL is your `redirectUri`. Leave
**Enable Device Flow** off, then **Register application**, **Generate a new
client secret**, and copy it with the **Client ID**. The scopes asked for are
`read:user user:email`; `user:email` is what `/user/emails` requires for an
OAuth app token.

**A GitHub App.** **Settings > Developer settings > GitHub Apps > New GitHub
App**. Set the **Callback URL** to your `redirectUri`, tick **Request user
authorization (OAuth) during installation** if you want the install flow to
prompt too, and generate a client secret on the app's settings page; only the
sign-in code exchange is used. A GitHub App has permissions rather than scopes
(the `scope` parameter does not control them): under **Permissions > Account
permissions**, set **Email addresses** to **Read-only**, or `/user/emails` is
refused and every sign-in fails at `GitHub /user/emails`. Untick webhook
**Active**: an app used only to sign in needs none.

Reference: [Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app),
[Scopes for OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps),
[Registering a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app),
[Emails REST API](https://docs.github.com/en/rest/users/emails).

## Options

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `clientId` | `string` | required | The app's client id |
| `clientSecret` | `string` | this or `clientSecretFile` | Its secret |
| `clientSecretFile` | `string` | this or `clientSecret` | The path of a file holding the secret, read once at wiring: mode `0400` or `0600`, owned by the process's user. Never both |
| `redirectUri` | `string` | required | `https`, or `http` on a loopback host; registered exactly |
| `fetch` | `SocialFetch` | global `fetch` | Used for every request to GitHub, API calls included |
| `timeout` | `number` | `10000` | Milliseconds each request may take; past it the step fails as `unreachable` |

```ts
type GithubOptions = ProviderCredentials;
```

## The identity

GitHub speaks OAuth 2.0 and no OpenID Connect, so after the code exchange the
package calls `GET https://api.github.com/user` and `GET /user/emails` with the
access token (PKCE and `state` are used; there is no ID token and no `nonce`).

| Field | From |
| --- | --- |
| `accountId` | the numeric user id, as a string. A login can be renamed; the id cannot |
| `email` | the address that is both **primary** and **verified**, else `null` |
| `emailVerified` | `true` exactly when `email` is not `null` |
| `name`, `picture` | `name` and `avatar_url`, when present |
| `givenName`, `familyName`, `locale` | never set: the GitHub API has no such fields |

A verified secondary address is not taken: it is not the one the account answers
to. A user with no verified primary address has `email: null`: they cannot sign
up, and cannot be linked by e-mail; a signed-in user can still link their GitHub
account (see the core guide).

## Wiring beside Google

```ts
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { github, google } from '@softistx/janus-social';
import { z } from 'zod';

const base = 'https://app.example.com/auth'; // yours

export const auth = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store: createMemoryStores(), // tests only
	hasher: scryptHasher(),
	social: {
		providers: {
			google: google({ clientId: 'g-id', clientSecret: 'g-secret', redirectUri: `${base}/google/callback` }),
			github: github({ clientId: 'h-id', clientSecret: 'h-secret', redirectUri: `${base}/github/callback` }),
		},
		signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }),
	},
});
```

## Traps

- `fetch` replaces the global one for the API calls too, so a stub for the
  token endpoint must answer `/user` and `/user/emails` as well.
- A token response that holds no access token is a refusal at "the token
  response", whatever its HTTP status.
- GitHub Enterprise Server is not supported yet: the endpoints are
  `github.com`'s. See the [roadmap](../roadmap.md).

More in [troubleshooting](../troubleshooting.md).
