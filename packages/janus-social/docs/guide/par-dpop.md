# Servers that require PAR or DPoP

This page is for signing in with an OpenID Connect server that wants the authorization request pushed
(RFC 9126), or the tokens bound to a key (DPoP, RFC 9449). Both are options of `oidcProvider` and
`oidcStepUp`; Google, Microsoft, GitHub and `oauth2Provider` do not take them.

```ts
import { oidcProvider } from '@softistx/janus-social';

export const provider = oidcProvider({
	issuer: 'https://login.example.com', // yours
	clientId: process.env.OIDC_CLIENT_ID!, // yours
	clientSecret: process.env.OIDC_CLIENT_SECRET!, // yours
	redirectUri: 'https://app.example.com/auth/oidc/callback', // yours
	pushedAuthorization: 'auto', // the default: push when the server requires it
	dpop: true, // opt in: ES256 proofs on the token request
});
```

## Pushed authorization requests

A server that sets `require_pushed_authorization_requests: true` in its discovery refuses an authorization
URL that carries the parameters: the sign-in fails at its page with `invalid_request`. With
`pushedAuthorization: 'auto'` (the default) the package sees that flag and pushes instead.

| Value | Pushes when | Fails with `PROVIDER_ERROR` when |
| --- | --- | --- |
| `'auto'` (default) | discovery says `require_pushed_authorization_requests: true` | it does, and discovery lists no `pushed_authorization_request_endpoint` |
| `'always'` | the server lists a `pushed_authorization_request_endpoint`, required or not | it lists none |

What is pushed: every parameter the URL carries otherwise (PKCE challenge, `state`, `nonce`, the scopes, a
step-up's `acr_values` and `max_age`), authenticated with the client secret the way the token request is
(`client_secret_post`, or basic when the server does not list post). The visitor is then sent to the
authorization endpoint with only `client_id` and the `request_uri` the server answered. A refusal, or an
answer without a `request_uri`, is a `PROVIDER_ERROR` at the step "the pushed authorization request";
the message carries no parameter and no secret.

## DPoP

With `dpop: true` (ES256) or `dpop: { algorithm: 'EdDSA' }`, the token request carries a `DPoP` proof
(`typ: dpop+jwt`, the public key as `jwk`, `htm: POST`, `htu` the token endpoint) signed by a fresh,
non-extractable key pair made for that exchange (`EdDSA` makes an Ed25519 key, and the proof's `alg` header then reads `Ed25519`). The tokens are used once, to read the ID token, so no key
is kept.

When the token endpoint answers `use_dpop_nonce`, the request is sent once more with the server's nonce. A
second refusal is a `PROVIDER_ERROR` at the step "the token response".

Not covered, on purpose: `dpop_jkt` at the authorization request (the key does not exist yet), and refresh
(janus-social redeems one code per sign-in and never refreshes).

See the [troubleshooting entries](../troubleshooting.md) for the errors, and the
[roadmap](../roadmap.md) for key persistence.
