---
'@softistx/janus': minor
---

Resolve social providers at request time: `social.resolveProvider(name)` looks a provider up when a flow starts and again when its callback arrives, for providers kept outside the configuration (a tenant's own identity provider). A name in `providers` of any user type wins without a call to the resolver, a name that fails the provider-name pattern never reaches the resolver, `null` is `SOCIAL_PROVIDER_UNKNOWN`, and a throw (a `StoreFailure` included) propagates untouched. `providers` may be left out when a resolver is given.
