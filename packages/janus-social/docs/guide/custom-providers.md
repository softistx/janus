# Your own provider

This page is for signing in with an identity provider the presets do not cover:
`oidcProvider` for anything that speaks OpenID Connect, `oauth2Provider` for a
plain OAuth 2.0 provider, and a hand-written `SocialProvider` for the rest.

## OpenID Connect: `oidcProvider`

```ts
import { oidcProvider } from '@softistx/janus-social';

export const provider = oidcProvider({
	issuer: 'https://id.example.com', // yours: the provider's issuer URL
	clientId: process.env.OIDC_CLIENT_ID!, // yours
	clientSecret: process.env.OIDC_CLIENT_SECRET!, // yours
	redirectUri: 'https://app.example.com/auth/sso/callback', // yours: registered with the provider
});
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `issuer` | `string` | required | An `https` URL; `<issuer>/.well-known/openid-configuration` is read on first use and kept (a failure is not kept) |
| `clientId`, `clientSecret`, `redirectUri` | `string` | required | The app registration; the redirect URI is `https`, or `http` on a loopback host |
| `scopes` | `readonly string[]` | `['openid', 'email', 'profile']` | Scopes to ask for; `openid` is always added; none may hold a space |
| `fetch` | `SocialFetch` | global `fetch` | Used for discovery and every other request |
| `timeout` | `number` | `10000` | Milliseconds each request may take; past it the step fails as `unreachable` |

```ts
interface OidcProviderOptions extends ProviderCredentials {
	readonly issuer: string;
	readonly scopes?: readonly string[];
}
```

The identity comes from the ID token alone: `accountId` is `sub`, `email` is the
`email` claim, and `emailVerified` is `email_verified` being `true` (or `"true"`).
There is no userinfo call, so the provider must put `email` and `email_verified`
in the ID token (ask for the `email` scope). The token's `iss`, `aud`, `exp` and
`nonce` are checked; its signature is not, for the direct TLS exchange. The secret
is sent in the body when the provider lists `client_secret_post`, else as HTTP
Basic.

A flow's `stepUp` request (`acr_values`, `max_age`) is sent by `oidcProvider` and
`oidcStepUp` and not by the other presets: see [OIDC step-up](oidc-step-up.md#one-sign-in-at-a-time).

## Plain OAuth 2.0: `oauth2Provider`

```ts
import { oauth2Provider } from '@softistx/janus-social';

export const provider = oauth2Provider({
	authorizationEndpoint: 'https://id.example.com/oauth/authorize', // yours
	tokenEndpoint: 'https://id.example.com/oauth/token', // yours
	clientId: process.env.SSO_CLIENT_ID!,
	clientSecret: process.env.SSO_CLIENT_SECRET!,
	redirectUri: 'https://app.example.com/auth/sso/callback',
	scopes: ['profile', 'email'], // yours: exactly what is asked for
	identity: async (accessToken, fetch) => {
		const answer = await fetch('https://id.example.com/api/me', {
			headers: { authorization: `Bearer ${accessToken}` },
		});
		if (!answer.ok) throw new Error('the profile request failed');
		const me = (await answer.json()) as { id: number; email?: string; email_confirmed?: boolean };
		return {
			accountId: String(me.id),
			email: me.email ?? null,
			emailVerified: me.email !== undefined && me.email_confirmed === true,
		};
	},
});
```

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `authorizationEndpoint`, `tokenEndpoint` | `string` | required | `https` URLs |
| `scopes` | `readonly string[]` | required | Asked for exactly as given, no spaces inside one |
| `identity` | `(accessToken, fetch) => Promise<OAuth2Identity>` | required | Reads the account with the access token |
| `clientAuthentication` | `'post' \| 'basic'` | `'post'` | How the secret reaches the token endpoint |
| `clientId`, `clientSecret`, `redirectUri`, `fetch` | | | As above |

```ts
// The same shape as the core's SocialIdentity: OAuth2Identity is an alias of it
interface OAuth2Identity {
	readonly accountId: string;
	readonly email: string | null;
	readonly emailVerified: boolean;
	readonly name?: string;
	readonly picture?: string;
	// Optional: an OIDC provider's given_name, family_name and locale, trimmed.
	// social.signUp receives them; leave them out when the provider has none.
	readonly givenName?: string;
	readonly familyName?: string;
	readonly locale?: string;
}
```

- **`identity` is the only voucher for the e-mail.** Answer `emailVerified: true`
  only for an address the provider itself says the account holds. The core links
  accounts by e-mail on that word.
- **`accountId` is the provider's stable id**, not a login or an e-mail, which can
  change.
- **Use the `fetch` you are given**, not the global one: it is yours when you
  passed `fetch` to the provider, so a test stub reaches it.
- **Throw to refuse.** A `SocialError` passes through; anything else becomes
  `PROVIDER_ERROR` at "the account request" (`unreachable` for a network error,
  else `refused`).
- PKCE `S256` and `state` are used; there is no `nonce`, since there is no ID token.

## Neither: a `SocialProvider` by hand

For a provider that needs a signed JWT as its client secret, a form post, or
anything else, write the two calls the core asks for. The contract (what the
provider must check, how `emailVerified` is honest) is in the
[core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md#writing-a-provider).
Throw a `SocialError('PROVIDER_ERROR', ...)` with a `reason` to be logged the
way this package's providers are.

```ts
import { SocialError, type SocialProvider } from '@softistx/janus';

export const provider: SocialProvider = {
	async authorizationUrl({ state }) {
		const url = new URL('https://id.example.com/authorize');
		url.searchParams.set('state', state);
		// ...client_id, redirect_uri, scope, code_challenge from codeVerifier, nonce
		return url;
	},
	async exchange({ callback, state }) {
		if (callback.get('state') !== state) {
			throw new SocialError('PROVIDER_ERROR', 'the authorization response: refused', { reason: 'refused' });
		}
		// ...trade callback.get('code') with codeVerifier, read the account
		return { accountId: 'abc', email: null, emailVerified: false };
	},
};
```

### Recording the upstream proof in the session

A provider that reports `acr` and `amr` (an array of strings) on its identity can set
`federatedAmr: { acr: { 'urn:example:mfa': ['mfa'] }, amr: { otp: ['otp'] } }`: the session's `amr` then
holds `fed` plus the mapped RFC 8176 methods, and nothing the mapping does not name. Set it only for an
issuer you operate or trust; see the [core guide](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md).

### Supporting a step-up

A provider by hand opts in with `supportsStepUp: true`. It then gets `flow.stepUp`
(`{ acrValues: string[] | null, maxAge: number | null }`, or `null`) on both calls, sends it to the
authorization server, and reports `acr` and `authTime` (a `Date`) on the identity it answers; the core
refuses a flow whose identity does not prove the request. Without the flag, a flow asking for a step-up is
refused at `start`: set it only when the server honours `acr_values`.

```ts
export const provider: SocialProvider = {
	supportsStepUp: true,
	async authorizationUrl({ state, stepUp }) {
		const url = new URL('https://id.example.com/authorize');
		url.searchParams.set('state', state);
		if (stepUp?.acrValues) url.searchParams.set('acr_values', stepUp.acrValues.join(' '));
		if (stepUp?.maxAge !== null && stepUp?.maxAge !== undefined) url.searchParams.set('max_age', String(stepUp.maxAge));
		return url;
	},
	async exchange() {
		return { accountId: 'abc', email: null, emailVerified: false, acr: 'urn:example:mfa', authTime: new Date() };
	},
};
```

## Testing

Pass `fetch` to the provider and answer the provider's endpoints from a stub; no
network is needed, and nothing else reaches the identity provider. A fake
`SocialProvider` for the whole flow is in the core guide.

```ts
import { oauth2Provider } from '@softistx/janus-social';

const calls: string[] = [];
export const provider = oauth2Provider({
	authorizationEndpoint: 'https://id.example.com/authorize',
	tokenEndpoint: 'https://id.example.com/token',
	clientId: 'client',
	clientSecret: 'secret',
	redirectUri: 'http://localhost:3000/callback',
	scopes: ['profile'],
	fetch: async (input) => {
		calls.push(String(input));
		return Response.json({ access_token: 'token', token_type: 'bearer' });
	},
	identity: async () => ({ accountId: '1', email: null, emailVerified: false }),
});
```

More in [troubleshooting](../troubleshooting.md).
