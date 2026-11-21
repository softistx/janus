---
'@softistx/janus-oauth': minor
---

GraphQL: `oauthResolvers()` types every resolver as a GraphQL resolver `(parent, args, context, info)` instead of `(...args: never[]) => Promise<unknown>`. `Mutation.approveOAuthRequest` takes `ApproveOAuthRequestArgs` and answers `Promise<OAuthDecisionView>` (`{ redirectTo; grantId? }`), so a host can wrap and call it without a cast. `OAuthResolvers` is now generic over the context (`OAuthResolvers<Ctx>`, default `OAuthGraphQLContext`) and `oauthResolvers<Ctx>()` returns it; the admin fields are optional. New type exports: `OAuthFieldResolver`, `OAuthDecisionView`, `OAuthRequestView`, `OAuthConnectedAppView`, `OAuthDeviceRequestView`, `OAuthClientView`, `OAuthScopeView`, `ApproveOAuthRequestArgs`, `ApproveOAuthDeviceRequestArgs`, `OAuthViewerQueryResolvers`, `OAuthViewerMutationResolvers`, `OAuthAdminResolvers`. Fixes #1028.
