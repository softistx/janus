---
'@softistx/janus-hono': minor
---

Add `passkeyRoutes(auth, options?)` (and `bindJanus(...).passkeyRoutes(options?)`), opt-in JSON routes for passkeys as a second factor: `GET /` lists the user's passkeys, `POST /registration-options` and `POST /` register one, `POST /:credentialId/rename` and `DELETE /:credentialId` manage them, `POST /sign-in` answers a sign-in's second factor with an assertion (session cookie, optional device cookie, `onSignedIn` for a bearer client), and `POST /step-up` with `POST /step-up/confirm` step up by passkey when `auth.stepUp` exists. Refusals go through `janusErrors()`; `bodyOf()` now carries `field: 'name'` for `PASSKEY_INVALID` and `maxActive` for `PASSKEY_LIMIT`. Needs `@softistx/janus` with passkeys. With several user types, `passkeyRoutes(auth, { type })` reads `auth[type].passkeys`, `.secondFactor` and `.stepUp`, and `type` is required (a compile error without it or with an unknown one).
