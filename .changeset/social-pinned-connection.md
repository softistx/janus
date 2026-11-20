---
'@softistx/janus-social': patch
---

OIDC connections now connect to the address that was checked: the host of each request (discovery, key set, token, pushed authorization) is resolved once, and the request goes only to the addresses that passed the URL policy, with the name kept for TLS and the `Host` header. A DNS-rebinding server (public to the check, private afterwards) no longer reaches a private address. This is the default transport, on `node:https`; a `fetch` you pass, or an HTTPS proxy named by `HTTPS_PROXY`, keeps the platform's `fetch` and is not pinned.
