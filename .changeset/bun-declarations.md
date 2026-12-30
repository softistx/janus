---
'@softistx/janus': patch
'@softistx/janus-drizzle': patch
'@softistx/janus-graphql': patch
'@softistx/janus-hono': patch
'@softistx/janus-kit': patch
'@softistx/janus-mail': patch
'@softistx/janus-mongo': patch
'@softistx/janus-oauth': patch
'@softistx/janus-oauth-mongo': patch
'@softistx/janus-oidc': patch
'@softistx/janus-passkeys': patch
'@softistx/janus-redis': patch
'@softistx/janus-social': patch
'@softistx/janus-telemetry': patch
'@softistx/janus-webhooks': patch
'@softistx/janus-webhooks-redis': patch
---

The type declarations now resolve under `"moduleResolution": "nodenext"` (and
`"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
and there is nothing to adapt.

`@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
`bundler` if `skipLibCheck` is off.
