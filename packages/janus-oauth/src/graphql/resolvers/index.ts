/**
 * The resolvers of `oauthTypeDefs`: the consent screen's query and decisions,
 * and the viewer's connected applications, on `@softistx/janus-graphql`'s guards.
 */

import { adminResolvers } from './admin';
import { deviceResolvers } from './device';
import { mutationResolvers } from './mutation';
import { queryResolvers } from './query';
import type { OAuthAdminResolvers, OAuthResolvers } from './results';
import { resolverKit } from './shared';
import type { OAuthGraphQLContext, OAuthResolversOptions } from './types';

export type {
	ApproveOAuthDeviceRequestArgs,
	ApproveOAuthRequestArgs,
	OAuthAdminResolvers,
	OAuthClientView,
	OAuthConnectedAppView,
	OAuthDecisionView,
	OAuthDeviceRequestView,
	OAuthFieldResolver,
	OAuthRequestView,
	OAuthResolvers,
	OAuthScopeView,
	OAuthViewerMutationResolvers,
	OAuthViewerQueryResolvers,
} from './results';
export type {
	OAuthApproval,
	OAuthApprovalRequest,
	OAuthApproveOptions,
	OAuthBoundOptions,
	OAuthGraphQLContext,
	OAuthGraphQLServer,
	OAuthResolversOptions,
	OAuthServerOf,
	OAuthViewer,
} from './types';

/**
 * The resolvers of `oauthTypeDefs`, keyed as `createSchema` expects. Every
 * field needs a signed-in user (`UNAUTHENTICATED` 401 otherwise);
 * `approveOAuthRequest` also needs a fresh session. A pending request that
 * `ownsRequest` refuses, an unknown one and a grant that is not the
 * viewer's are all `NOT_FOUND` 404, so ids cannot be probed.
 *
 * ```ts
 * const resolvers = [oauthResolvers({ oauth, scopeLabels: { read: 'Read your data' } }), appResolvers];
 * ```
 */
export function oauthResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
): OAuthResolvers<Ctx> {
	const kit = resolverKit(options);
	const admin: OAuthAdminResolvers<Ctx> | undefined =
		options.admin === undefined ? undefined : adminResolvers(options, kit);
	const device = deviceResolvers(options, kit);
	return {
		// biome-ignore lint/style/useNamingConvention: GraphQL type names
		Query: { ...queryResolvers(kit), ...admin?.query, ...device.query },
		// biome-ignore lint/style/useNamingConvention: GraphQL type names
		Mutation: {
			...mutationResolvers(options, kit),
			...admin?.mutation,
			...device.mutation,
		},
	};
}
