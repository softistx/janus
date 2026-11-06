import { denial, requireFresh } from '@softistx/janus-graphql';
import { translated } from '../errors';
import type { ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthGraphQLServer,
	OAuthResolver,
	OAuthResolversOptions,
} from './types';

/** The viewer's decisions: approve or deny a request, revoke one of their connected applications. */
export function mutationResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
): Record<string, OAuthResolver> {
	const oauth: OAuthGraphQLServer = options.oauth;
	const { freshWithin = '5m' } = options;
	const { viewerOf, pending } = kit;
	return {
		approveOAuthRequest: async (
			_: unknown,
			{ id, scopes }: { id: string; scopes?: readonly string[] | null },
			ctx: Ctx,
		) => {
			const user = await viewerOf(ctx);
			const session = await requireFresh(ctx, freshWithin);
			await pending(user, id, ctx);
			const approved = await translated(() =>
				oauth.approve(
					{ via: 'session', user, session },
					id,
					scopes ? { scopes } : {},
				),
			);
			return { redirectTo: approved.redirectTo, grantId: approved.grantId };
		},
		denyOAuthRequest: async (_: unknown, { id }: { id: string }, ctx: Ctx) => {
			await pending(await viewerOf(ctx), id, ctx);
			const denied = await translated(() => oauth.deny(id));
			return { redirectTo: denied.redirectTo, grantId: null };
		},
		revokeConnectedApp: async (
			_: unknown,
			{ id }: { id: string },
			ctx: Ctx,
		) => {
			if (!(await oauth.grants.revoke(await viewerOf(ctx), id))) {
				throw denial('NOT_FOUND', 'The connected application was not found');
			}
			return true;
		},
	};
}
