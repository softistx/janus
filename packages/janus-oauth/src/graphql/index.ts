/**
 * `@softistx/janus-oauth/graphql` — ready-made GraphQL for the OAuth screens, on
 * `@softistx/janus-graphql`'s guards:
 *
 * - `oauthTypeDefs` — `oauthRequest(id)` and `connectedApps`, and
 *   `approveOAuthRequest`, `denyOAuthRequest` and `revokeConnectedApp`
 *   (also shipped as `graphql/oauth.graphqls`);
 * - `oauthAdminTypeDefs` — another account's grants, listed and revoked
 *   (`graphql/oauth-admin.graphqls`);
 * - `oauthResolvers({ oauth, … })` — their resolvers; `bound` lets a
 *   consent bind the grant to one object (`approveOAuthRequest(bound:)`).
 *
 * `@softistx/janus-graphql` and `graphql` are optional peers: install them to use
 * this subpath; the main entry needs neither.
 */

export {
	type ApproveOAuthDeviceRequestArgs,
	type ApproveOAuthRequestArgs,
	type OAuthAdminResolvers,
	type OAuthApproval,
	type OAuthApprovalRequest,
	type OAuthApproveOptions,
	type OAuthBoundOptions,
	type OAuthClientView,
	type OAuthConnectedAppView,
	type OAuthDecisionView,
	type OAuthDeviceRequestView,
	type OAuthFieldResolver,
	type OAuthGraphQLContext,
	type OAuthGraphQLServer,
	type OAuthRequestView,
	type OAuthResolvers,
	type OAuthResolversOptions,
	type OAuthScopeView,
	type OAuthServerOf,
	type OAuthViewer,
	type OAuthViewerMutationResolvers,
	type OAuthViewerQueryResolvers,
	oauthResolvers,
} from './resolvers';
export { oauthAdminTypeDefs, oauthTypeDefs } from './sdl';
