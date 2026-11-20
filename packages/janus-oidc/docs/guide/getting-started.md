# Getting started

This page turns a working `@softistx/janus-oauth` server into an OpenID
Provider. It assumes the server issues JWT access tokens; if it does not yet,
start with [keys](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/guide/keys.md).

## 1. Signing keys

The ID Token is signed with the **current** key of the store that signs your
access tokens, and verified with the JWKS the OAuth server already serves.
Rotate once before the first token:

```ts
import { createMemorySigningKeys, rotateSigningKeys } from '@softistx/janus-oauth';

const keys = createMemorySigningKeys(); // production: createMongoSigningKeys(db, { encryptionKey })
await rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' });
```

Call `rotateSigningKeys` again from a scheduled job. A client that cached the
JWKS keeps verifying through `lead` and `retireAfter`.

## 2. The provider and the server

```ts
const oidc = createOidcProvider({ claims });

const oauth = createOAuthServer({
	auth, store, issuer,
	resources: { [userinfo]: { scopes: ['openid', 'profile', 'email'] } },
	defaultResource: userinfo,
	accessTokens: { format: 'jwt', keys },
	tokenResponse: oidc.tokenResponse({ issuer, keys }),
});
```

- `keys` is **one store**: the one given to `accessTokens.keys` and to `tokenResponse`. The ID Token is signed with it and verified with the JWKS the server publishes from it.
- `tokenResponse` is the `janus-oauth` hook. It cannot override the standard
  token fields, and it adds nothing unless the granted scopes include `openid`, and nothing on a [token exchange](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/guide/token-exchange.md#janus-oidc) answer, whatever its scopes (the answer's `scope` can include `openid` and still carry no `id_token`), and nothing on a [client credentials](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-oauth/docs/guide/client-credentials.md) answer, which has no user.
- `defaultResource` lets a client that sends no `resource` (most OpenID
  clients do not) get tokens for the userinfo resource.
- The resource lists the scopes a client may ask for. `openid` is required.

## 3. The handlers

```ts
const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
const openid = oidc.endpoints(oauth, endpoints, { resource: userinfo });
```

`openid.routes` holds three routes (the discovery document and userinfo, GET
and POST), ready to mount beside `endpoints.routes`. `openid.urls` has the
absolute URLs the document announces. If your API is a different resource from
userinfo, add it to `resources` and pass the one userinfo accepts as
`resource`.

## 4. The consent screen passes the authentication

The ID Token states how and when the user signed in. Give `approve` what you
know:

```ts
await oauth.approve(authenticated, requestId, {
	amr: ['pwd', 'otp'],
	acr: 'urn:example:mfa',
});
```

`authTime` defaults to `session.authenticatedAt` when you pass the
`Authenticated` that `oauth.consent()` answered. The `nonce` of the request is
carried for you.

## 5. Try it

With `oauth4webapi`: read the discovery document with `processDiscoveryResponse`,
run the code flow with `nonce` and PKCE, validate with
`processAuthorizationCodeResponse(…, { expectedNonce, requireIdToken: true })`
and call `userInfoRequest` with the access token. This package's own specs do
exactly that.
