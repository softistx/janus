---
'@softistx/janus-social': minor
---

`oidcConnections` resists an identity provider mix-up (RFC 9207). `redirectUri` may be a function of the record, for a callback URL per connection, and `connections.callback(id, parameters)` binds a callback to the connection its URL names: a response that arrives at one connection's callback is never redeemed at another's provider. With a function, an unbound callback is refused. A record's `requireIssParameter: true` refuses an authorization response without the `iss` parameter, and `connections.advertisesIssParameter({ issuer })` says whether the provider advertises it. A string `redirectUri` behaves as before. The `OidcConnections` type gains `callback` and `advertisesIssParameter`, so a hand-written double of it needs both.
