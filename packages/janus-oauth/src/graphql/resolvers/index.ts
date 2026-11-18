/**
 * The resolvers of `oauthTypeDefs`: the consent screen's query and decisions,
 * and the viewer's connected applications, on `@softistx/janus-graphql`'s guards.
 */

import { adminResolvers } from './admin';
import { deviceResolvers } from './device';
import { mutationResolvers } from './mutation';
import { queryResolvers } from './query';
import { resolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolvers,
	OAuthResolversOptions,
} from './types';

export type {
	OAuthApproval,
	OAuthApprovalRequest,
	OAuthApproveOptions,
	OAuthBoundOptions,
	OAuthGraphQLContext,
	OAuthGraphQLServer,
	OAuthResolvers,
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
): OAuthResolvers {
	const kit = resolverKit(options);
	const query = queryResolvers(kit);
	const mutation = mutationResolvers(options, kit);
	if (options.admin !== undefined) {
		const extra = adminResolvers(options, kit);
		Object.assign(query, extra.query);
		Object.assign(mutation, extra.mutation);
	}
	const device = deviceResolvers(options, kit);
	Object.assign(query, device.query);
	Object.assign(mutation, device.mutation);
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	return { Query: query, Mutation: mutation };
}
