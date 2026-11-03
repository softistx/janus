---
'@nxgt/janus-oauth': patch
---

A refused scope on `approveOAuthRequest` now reaches the client as `BAD_USER_INPUT` (400) under Yoga's default error masking, instead of `INTERNAL_SERVER_ERROR` "Unexpected error.". Fixes #350.
