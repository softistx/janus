---
'@nxgt/janus-oauth': patch
---

Describe the rest of the shipped OAuth GraphQL SDL (`graphql/oauth.graphqls`, `graphql/oauth-admin.graphqls`, `oauthTypeDefs`, `oauthAdminTypeDefs`): `OAuthRequest.id/client/scopes`, `OAuthConnectedApp.client/resource/scopes`, `OAuthScope.name` and the arguments of `oauthRequest`, `approveOAuthRequest`, `denyOAuthRequest`, `revokeConnectedApp`, `adminConnectedApps` and `adminRevokeConnectedApp`. `sdl.spec.ts` now fails on any shipped element without a description.
