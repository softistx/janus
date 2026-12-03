# Logout (RP-Initiated Logout)

`endSession` adds the `end_session_endpoint` of
[OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html):
a client sends the user's browser there, the provider ends the session, and the
browser comes back to the client. It is off until you pass the option.

```ts
// sessions, flash, audit and claims stand for your own code
const oidc = createOidcProvider({
	claims,
	endSession: {
		// end the session of `subject`; `sid` is set only when the hint carried one
		endSession: async ({ request, subject, sid, clientId }) => {
			const current = await sessions.current(request); // reads the cookie of the request
			if (current?.userId !== subject) return 'otherUser';
			await sessions.revoke(current.id);
			audit('logout', { subject, clientId, sid });
			return 'ended';
		},
		// a page that asks "sign out of the app?", used when the hint cannot be trusted
		confirm: async ({ request, redirectTo }) => {
			// keep the target on the server (a session flash), never in the URL
			await flash.set(request, { logoutRedirect: redirectTo });
			return new Response(null, {
				status: 302,
				headers: {
					location: new URL('/logout/confirm', request.url).href,
					'cache-control': 'no-store',
				},
			});
		},
		defaultRedirect: '/signed-out', // where a logout with no post_logout_redirect_uri lands
	},
});
```

`confirm` must return a `Response` (`Response.redirect` throws on a relative
URL, so build the redirect as above or pass an absolute URL made from
`request.url`). Answer it with `Cache-Control: no-store`: it depends on the
browser's session.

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

```ts
await oauth.createClient({
	name: 'Example app',
	redirectUris: ['https://app.example.test/callback'],
	postLogoutRedirectUris: ['https://app.example.test/signed-out'],
});
```

The field is optional: a client without it has none, and any
`post_logout_redirect_uri` is then refused. A client known by a metadata
document (a URL `client_id`) is looked up like at `/authorize`: when its stored
copy lapsed the document is fetched again, an outbound request that the
metadata fetcher's SSRF guard governs. A document that cannot be used is a
`400`, never a redirect.

## The request

| Parameter | Meaning |
| --- | --- |
| `id_token_hint` | An ID Token this issuer signed. Checked: the signature (against the issuer's keys), `iss`, a non-empty `sub`, `aud`, and `typ` (absent or `JWT`: an access token, `at+jwt`, is no hint). **Its expiry is not checked** (Logout §2). Its `aud` must contain `client_id` when both are given. |
| `client_id` | The client. Defaults to the hint's single audience. |
| `post_logout_redirect_uri` | Where to send the browser. Exactly registered for the client, else a 400 and no redirect. |
| `state` | Added to the redirect. |
| `logout_hint`, `ui_locales` | Passed to `confirm` untouched. |

A parameter sent twice is a 400, an empty one is absent; a `POST` must be
`application/x-www-form-urlencoded` and at most 16 KiB.

Every refusal is JSON with `error: "invalid_request"`, its `error_description`
and a stable `error_reason` (`redirect_not_registered`, `unknown_client`,
`repeated_parameter`, `unsupported_content_type`, `body_too_large`,
`method_not_allowed`), typed `EndSessionRefusalReason`. Branch on the reason,
never on the description. The codes are in the
[troubleshooting page](../troubleshooting.md#end-session-refusal-codes-error_reason).

```
GET /end-session?id_token_hint=eyJhbGciOi...
    &post_logout_redirect_uri=https%3A%2F%2Fapp.example.test%2Fsigned-out
    &state=af0ifjsldkj
```

The browser lands on `https://app.example.test/signed-out?state=af0ifjsldkj`.
With no `post_logout_redirect_uri` it lands on `defaultRedirect`, with no
`state`.

## What happens

1. The redirect URI is checked **first**. A URI that is not registered gives a
   `400 invalid_request` and nothing is ended: no hook runs and the browser is
   never redirected to an address the client did not register.
2. With a valid hint and an identifiable client, `endSession` runs. It answers
   `'ended'` (the browser is redirected, 302, to the redirect URI with `state`,
   or to `defaultRedirect`) or `'otherUser'` (the browser holds a session of
   someone else: `confirm` runs with `reason: 'otherUser'`).
3. With no hint (`reason: 'missingHint'`), an unverifiable one or one that
   contradicts `client_id` (`reason: 'invalidHint'`), or a valid one with
   several audiences and no `client_id` (`reason: 'ambiguousClient'`),
   `confirm` runs and must return the `Response` that asks the user. It
   receives `redirectTo`, the already validated target to go to once the user
   confirms, `subject` (the hint's, or `null`), `clientId` (or `null`),
   `logoutHint` and `uiLocales`. **`confirm` ends nothing**: once the user
   agrees, your confirm route ends the session itself, then redirects to the
   target you kept.

## Traps

- **Never end sessions by `sub` alone.** An expired hint is accepted by
  design, and a hint is a bearer value that may leak: ending every session of
  the subject lets whoever holds an old ID Token sign the user out everywhere.
  `endSession` ends the session of the request's browser, and answers
  `'otherUser'` when that is someone else.
- **The confirm page's POST needs CSRF protection**, like any state-changing
  form: a logout started by a link must not sign the user out without their
  click.
- **No target in the URL.** Passing `redirectTo` as `?next=` to your confirm
  page makes it an open redirect. Keep it server-side (a session flash) or
  signed.
- **`sid`** is passed to `endSession` only when the hint has one. The ID
  Tokens `@softistx/janus-oidc` issues carry the approval's `sid`, but an
  approval made without a session has none: do not rely on it.
- **The confirm response is not cacheable**: send `Cache-Control: no-store`.

`endSession` reads the session from the request (`ctx.request`): the provider
holds no session of its own. A failing hook, store or key store rejects, for
your framework's error handling.
