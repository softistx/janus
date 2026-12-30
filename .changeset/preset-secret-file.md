---
'@softistx/janus-social': minor
---

`google` and `github` take `clientSecretFile`, the path of a file holding the
client secret, in place of `clientSecret`, with the checks `clavixProvider`
makes (regular file, mode `0400` or `0600`, owned by the process's user, not
empty). Giving both is a `TypeError`. `readSecretFile` and the `SecretSource`
type are exported.
