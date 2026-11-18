---
'@softistx/janus-social': minor
---

Add the record of an upstream OpenID Connect connection and its read-only source: `OidcConnection`, `ConnectionSource`, `checkConnection(record)` for the application's admin write path, and `createMemoryConnections(records)` as a reference source. Asymmetric ID token algorithms only (`none` and `HS*` are refused), e-mail domains lowercased and converted to punycode (malformed domains and IP literals refused), the issuer held exactly as written (no empty, `.` or `..` path segment, lowercase scheme and host), unknown keys refused, and the caller's record never frozen. The building block of the coming `oidcConnections`; nothing calls it yet.
