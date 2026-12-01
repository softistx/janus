# Several issuers

`createOAuthIssuers` serves one OAuth server per tenant, built on demand and
cached. The OpenID provider follows: each issuer has its **own** hook (its
keys, its `iss`), its own discovery document and its own JWKS, and a token of
one issuer is no good at another.

```ts
const oidc = createOidcProvider({ claims });

const issuers = createOAuthIssuers({
	resolve: (request) => tenants.byHost(request.headers.get('host')),
	build: async (tenant) => ({
		auth, 
		store: await storeOf(tenant),
		issuer: tenant.issuer,
		resources: { [userinfoOf(tenant)]: { scopes: ['openid', 'profile', 'email'] } },
		defaultResource: userinfoOf(tenant),
		accessTokens: { format: 'jwt', keys: tenant.keys },
		// one hook per issuer: made inside build, with the tenant's keys
		tokenResponse: oidc.tokenResponse({ issuer: tenant.issuer, keys: tenant.keys }),
	}),
	endpoints: { consentUrl: '/consent' }, // required: the provider asks the metadata endpoint
});

const openid = oidc.issuers(issuers, { resource: (issuer) => `${issuer}/userinfo` });

app.all('*', async (c) => (await openid.handle(c.req.raw)) ?? issuers.handle(c.req.raw));
```

## How a request is routed

`openid.handle(request)`:

1. asks the issuers for the request's server (`resolve`, then the cache): no
   issuer is `null`;
2. compares the pathname with the two routes **of that issuer** (its discovery
   path and its userinfo path);
3. answers the matching handler, or `null`, so the request falls through to
   `issuers.handle`.

## Back-channel logout

`provider.backchannelLogout(oauth, request)` serves one issuer: call it once per
issuer, with that issuer's server (`serverOf(tenant)`, or any object with
`issuer` and `client()`). It finds the signing keys of the issuer a
`tokenResponse` was made for in this process; for a server built in another one
(a job after a restart, before any request built the tenant), pass them:
`backchannelLogout(server, { subject, clientIds, keys: tenant.keys })`. See
[Back-channel logout](back-channel-logout.md#several-issuers).

## Isolation

- The hook closes over the tenant's `keys` and `issuer`: an ID Token of tenant
  A verifies only with A's JWKS and states A's `iss`.
- The `claims` function is the same for all tenants, and it is given the issuer
  as its third argument: `claims(user, scopes, { issuer })`. Look the user up
  within that issuer's partition, on userinfo and in the ID Token alike.
- `resource` is a string shared by every issuer, or a function of the issuer.
- A server built by `build` **without** a hook made by this provider is a
  configuration error, thrown on the first OpenID request to that issuer.
- `issuers` must have `endpoints` given: the provider reads each issuer's RFC
  8414 document through `issuers.handle`, so a path or host the application
  customised is followed.
