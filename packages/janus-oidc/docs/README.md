# @softistx/janus-oidc — documentation

The [README](../README.md) shows the wiring in one example; these pages give the
detail. The words — grant, code, resource, signing key — are
`@softistx/janus-oauth`'s, defined in
[its index](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/README.md#words).
The OpenID Connect hooks this package uses (`nonce`, `authTime`, `amr`, `acr`,
`tokenResponse`) are described in
[its OpenID hooks page](https://github.com/softistx/janus/blob/develop/packages/janus-oauth/docs/guide/openid-hooks.md).

| Page | Read it when |
| --- | --- |
| [Getting started](guide/getting-started.md) | You turn an OAuth server into an OpenID Provider: keys, the hook, the handlers, a first sign-in |
| [Claims and scopes](guide/claims.md) | You write `claims`, add scopes of your own, or want the claims in the ID Token |
| [Discovery](guide/discovery.md) | You need the document's members, its path, or what a client library reads from it |
| [Back-channel logout](guide/back-channel-logout.md) | You tell clients server to server that a session ended: the option, the registered URI, the logout token, the results |
| [Logout](guide/end-session.md) | You add the `end_session_endpoint`: the hooks, the client's `post_logout_redirect_uris`, the confirm page |
| [Several issuers](guide/issuers.md) | One process serves several tenants with `createOAuthIssuers` |
| [Troubleshooting](troubleshooting.md) | You have an error message or an unexpected status and want its cause and fix |
| [Roadmap](roadmap.md) | You want to know what is coming and what is deliberately not planned |
