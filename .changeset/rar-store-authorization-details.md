---
"@softistx/janus-oauth": minor
---

The store port keeps RFC 9396 authorization details: an optional `authorizationDetails` on authorization requests, codes, grants, access and refresh tokens, device authorizations and approved device decisions, and `authorizationDetailsTypes` on clients (absent when not given). The memory store keeps them deep-copied, seven conformance cases check them (a third-party store must pass them), `canonicalAuthorizationDetails(details)` is exported (the canonical JSON text of a list of details, for a store that keeps them as one string), and the store guide documents them. Nothing reads them yet.
