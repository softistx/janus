# @softistx/janus-social — documentation

The [README](../README.md) shows the wiring of the four presets and the two
core calls; these pages give the detail, one per provider and one for connections stored at runtime.

| Page | Read it when |
| --- | --- |
| [Google](guide/google.md) | You register an OAuth client in Google Cloud, restrict sign-in to a Workspace domain, or wonder which Google claim counts as a verified e-mail |
| [GitHub](guide/github.md) | You register an OAuth app or a GitHub App, and need to know which e-mail GitHub gives you and when it gives none |
| [Microsoft](guide/microsoft.md) | You register an app in Microsoft Entra: work, school or personal accounts, the tenant to choose, and the `xms_edov` claim that makes the e-mail count |
| [OIDC step-up](guide/oidc-step-up.md) | You sign in with an OpenID Connect tenant, and want to require a level of assurance (`acr`) or a recent authentication (`max_age`) |
| [Sign in with your OpenID provider](guide/clavix.md) | You add "Sign in with your OpenID provider" with `clavixProvider`: the secret file, PAR and DPoP, the e-mail rule, and skipping your own second factor when the provider already asked for one |
| [Export for a Clavix import](guide/clavix-export.md) | You leave embedded janus for Clavix and need the JSON Lines file `users:import` reads, from your Mongo user store, with one command |
| [PAR and DPoP](guide/par-dpop.md) | Your OpenID Connect server requires pushed authorization requests (`invalid_request` at the authorize page) or wants DPoP-bound tokens |
| [OIDC connections](guide/oidc-connections.md) | Your customers bring their own OpenID Connect identity provider (Entra ID, Okta, Google Workspace) and you store the connections in your database: wiring, the record, e-mail trust, home-realm discovery, a callback URL per connection against an identity provider mix-up, a per-connection Google Workspace hosted-domain (`hd`) check |
| [Your own provider](guide/custom-providers.md) | You sign in with another OpenID Connect provider (`oidcProvider`), a plain OAuth 2.0 one (`oauth2Provider`), or write a `SocialProvider` by hand |
| [Troubleshooting](troubleshooting.md) | You paste an error message into a search box: a wiring `TypeError`, a `PROVIDER_ERROR` step, `redirect_uri_mismatch`, `EMAIL_UNVERIFIED` after a Microsoft sign-up |
| [Roadmap](roadmap.md) | You want to know what is coming and what is not planned |

The flow itself (`start`, `complete`, the flow cookie, linking, the cases a
callback decides) is in
[Social sign-in](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/social.md)
of `@softistx/janus`.

## Words

The words of [`@softistx/janus`'s vocabulary](https://github.com/softistx/janus/blob/develop/packages/janus/docs/guide/vocabulary.md)
keep their meaning. This package adds:

| Word | Means | Not |
| --- | --- | --- |
| **provider** | A `SocialProvider`: the object under `social.providers` with `authorizationUrl` and `exchange`. Also the identity provider it talks to, where the sentence says so | "strategy", "connector" |
| **preset** | `google()`, `github()`, `microsoft()`, `oidcStepUp()` or `clavixProvider()`: a provider with its endpoints and rules already known | "adapter" |
| **app registration** | What you create in the identity provider's console to get a client id and a secret | "app" alone, "project" |
| **OIDC connection** | One tenant's identity provider as your application stores it (`OidcConnection`), read through a `ConnectionSource` and answered by `oidcConnections` as a provider named by its `id`. Not a database connection | "tenant provider", "SSO config" |
| **redirect URI** | The callback URL of your application, registered with the identity provider and given as `redirectUri`. They must be the same string | "callback URL" for the registration field only |
| **account id** | The provider's stable id for an account (`accountId`): `sub`, or GitHub's numeric id. The key of a link, never the e-mail | "user id" (that is yours) |
