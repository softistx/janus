---
'@softistx/janus-oauth': minor
---

Client metadata documents: the fetch connects to the address that was checked, and a port list.

- The default transport connects to one of the addresses that passed the public-address check (each in turn; the timeout covers every attempt together), keeping the host name for SNI, certificate validation and `Host`. The name is not resolved a second time, so a host that answers differently afterwards (DNS rebinding) is not reached. It uses `node:https` and no longer goes through the global `fetch`: a spec that stubbed `globalThis.fetch` injects `metadataDocuments.fetch` instead. It also ignores the `HTTP_PROXY`/`HTTPS_PROXY` variables: behind a mandatory egress proxy, inject a `fetch` that goes through it. With `resolve: false` nothing is checked for a host name and the global `fetch` is still used.
- An injected `metadataDocuments.fetch` receives the checked addresses as a third argument, `checked.addresses` (type `CheckedAddresses`), to connect to.
- `metadataDocuments.allowPorts` limits the ports a document may be served on (`[443]` for the standard port; a URL without a port is on 443). A port outside it is refused with the new `MetadataFailure` reason `port_not_allowed`. Default: any port, as before.
- A `client_id` that writes a port the URL parser drops (`https://host:443/p`, `:0443`, a bare `:`) is refused as `invalid_client_id`: only `https://host/p` names the document.
