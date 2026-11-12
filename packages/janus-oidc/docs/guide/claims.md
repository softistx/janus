# Claims and scopes

`claims(user, scopes, { issuer })` is the one place your user data enters. It is
given the user's id (`{ id }`), the scopes the token carries and the issuer the
request went through, and may be async. A callback that takes only the first
two arguments keeps working.

```ts
createOidcProvider({
	claims: async ({ id }) => {
		const user = await directory.find(id);
		return {
			name: user.name,
			given_name: user.firstName,
			email: user.email,
			email_verified: user.emailVerified,
			phone_number: user.phone,
			roles: user.roles, // a claim of your own
		};
	},
});
```

Return **everything you know**: the provider keeps the claims the granted scopes
release and drops the rest. The standard claim names are typed as OpenID Connect
spells them (`given_name`, `email_verified`, `updated_at` a number, `address` an
object); any other key is a claim of your own.

## What a scope releases

(OpenID Connect Core §5.4.)

| Scope | Claims |
| --- | --- |
| `openid` | `sub` only |
| `profile` | `name`, `family_name`, `given_name`, `middle_name`, `nickname`, `preferred_username`, `profile`, `picture`, `website`, `gender`, `birthdate`, `zoneinfo`, `locale`, `updated_at` |
| `email` | `email`, `email_verified` |
| `address` | `address` |
| `phone` | `phone_number`, `phone_number_verified` |

For scopes of your own, name the claims they release:

```ts
createOidcProvider({ claims, scopeClaims: { roles: ['roles'], 'read:orders': ['customer_id'] } });
```

A scope named in `scopeClaims` replaces the standard table for that scope. A
scope still has to be offered by a resource of the server to be requested.

## The issuer

The third argument is `{ issuer }`: the issuer identifier of the server that
authenticated the userinfo token, or that signs the ID Token. With one server it
is always the same string; with `issuers()` (several tenants) it is the issuer
`resolve` answered for the request, so users kept in one pool per issuer are
looked up in the right one:

```ts
createOidcProvider({
	claims: async ({ id }, _scopes, { issuer }) => {
		const user = await directory.partition(issuer).find(id);
		return { email: user.email };
	},
});
```

The same applies on both paths: userinfo and the ID Token (`includeClaims`).

## `sub` and the reserved claims

`sub` is always the user's id; it is the same in the ID Token and at userinfo.
`iss`, `aud`, `exp`, `iat`, `nbf`, `jti`, `auth_time`, `nonce`, `at_hash`,
`c_hash`, `amr`, `acr` and `azp` can never come from `claims` or a scope table.
The type refuses a `sub` in the returned object.

## Claims in the ID Token

By default the ID Token is small and the claims are at userinfo (Core §5.4: the
client asks for them with the access token). For a client that does not call
userinfo:

```ts
createOidcProvider({ claims, idToken: { includeClaims: true } });
```

`claims` then runs for each token response, with the same filtering.

## Failures

`claims` is on the path of every userinfo request. When it throws, the request
rejects and nothing is stored: the framework answers 503. Cache in the function
if your directory is slow.
