# Logout (RP-Initiated Logout)

`endSession` adds the `end_session_endpoint` of
[OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html):
a client sends the user's browser there, the provider ends the session, and the
browser comes back to the client. It is off until you pass the option.

```ts
const oidc = createOidcProvider({
	claims,
	endSession: {
		// end the session of `subject` (and of `sid` when the ID Token had one)
		endSession: async ({ subject, sid, clientId }) => {
			const current = await sessions.current(); // read the cookie of the request
			if (current?.userId !== subject) return 'otherUser';
			await sessions.revoke(current.id);
			return 'ended';
		},
		// a page that asks "sign out of the app?", used when the hint cannot be trusted
		confirm: ({ reason, redirectTo }) =>
			Response.redirect(`/logout/confirm?next=${encodeURIComponent(redirectTo)}`, 302),
		defaultRedirect: '/signed-out', // where a logout with no post_logout_redirect_uri lands
	},
});
```

`provider.endpoints()` then returns `endSession` (a handler) and
`urls.endSession`, and `routes` holds it for `GET` and `POST`. With several
issuers, `issuers().handle()` answers it for each issuer. The path is
`<issuer>/end-session`, or `paths.endSession` (a path or an absolute `https:`
URL). Discovery publishes `end_session_endpoint` only when the option is set.

## Registering the redirect URIs

`post_logout_redirect_uris` is client metadata, matched **exactly** (no
normalisation, no prefix). Set it on the client record
(`postLogoutRedirectUris`), with `createClient`, in dynamic registration
(`post_logout_redirect_uris`) or in a client metadata document. Each URI passes
the same rules as a `redirect_uri` (`https:`, loopback `http:`, no fragment),
and at most 10 are kept. In `dynamic: { redirectUris: [...] }` restricted mode
the allowed list also applies to them.

## The request

| Parameter | Meaning |
| --- | --- |
| `id_token_hint` | An ID Token this issuer signed. Its signature and `iss` are checked; **its expiry is not** (Logout §2). Its `aud` must contain `client_id` when both are given. |
| `client_id` | The client. Defaults to the hint's single audience. |
| `post_logout_redirect_uri` | Where to send the browser. Exactly registered for the client, else a 400 and no redirect. |
| `state` | Added to the redirect. |
| `logout_hint`, `ui_locales` | Passed to `confirm` untouched. |

A parameter sent twice, or an empty one, is treated as invalid or absent; a
`POST` must be `application/x-www-form-urlencoded`.

## What happens

1. The redirect URI is checked **first**. A URI that is not registered gives a
   `400 invalid_request` and nothing is ended: no hook runs and the browser is
   never redirected to an address the client did not register.
2. With a valid hint and an identifiable client, `endSession` runs. It answers
   `'ended'` (the browser is redirected, 302, to the redirect URI with `state`,
   or to `defaultRedirect`) or `'otherUser'` (the browser holds a session of
   someone else: `confirm` runs with `reason: 'otherUser'`).
3. With no hint (`reason: 'missingHint'`), an unverifiable one or one that
   contradicts `client_id` (`reason: 'invalidHint'`), `confirm` runs and must
   return the `Response` that asks the user. It receives `redirectTo`, the
   already validated target to go to once the user confirms, `subject` (the
   hint's, or `null`), `clientId` (or `null`), `logoutHint` and `uiLocales`.

`endSession` reads the session from the request (`ctx.request`): the provider
holds no session of its own. A failing hook, store or key store rejects, for
your framework's error handling.
