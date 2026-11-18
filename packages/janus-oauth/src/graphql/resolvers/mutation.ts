import { denial, requireFresh } from '@softistx/janus-graphql';
import type { OAuthBound } from '../../store/types';
import { translated } from '../errors';
import { beforeApprove } from './approval';
import { boundFor } from './bound';
import { selectedDetails } from './details';
import type { ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolver,
	OAuthResolversOptions,
} from './types';

/** The viewer's decisions: approve or deny a request, revoke one of their connected applications. */
export function mutationResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
): Record<string, OAuthResolver> {
	const { freshWithin = '5m' } = options;
	const { viewerOf, pending, serverOf } = kit;
	return {
		approveOAuthRequest: async (
			_: unknown,
			{
				id,
				scopes,
				authorizationDetails,
				bound,
			}: {
				id: string;
				scopes?: readonly string[] | null;
				authorizationDetails?: string | null;
				bound?: OAuthBound | null;
			},
			ctx: Ctx,
		) => {
			const user = await viewerOf(ctx);
			const session = await requireFresh(ctx, freshWithin);
			const selection = selectedDetails(authorizationDetails);
			const oauth = await serverOf(ctx);
			const request = await pending(oauth, user, id, ctx);
			const object = await boundFor(options.bound, user, bound, ctx);
			const authn = await beforeApprove(options, {
				flow: 'authorization_code',
				viewer: user,
				request,
				scopes,
				selection,
				ctx,
			});
			const approved = await translated(() =>
				oauth.approve({ via: 'session', user, session }, id, {
					...(scopes ? { scopes } : {}),
					...(selection === undefined
						? {}
						: { authorizationDetails: selection }),
					...(object === undefined ? {} : { bound: object }),
					...authn,
				}),
			);
			return { redirectTo: approved.redirectTo, grantId: approved.grantId };
		},
		denyOAuthRequest: async (_: unknown, { id }: { id: string }, ctx: Ctx) => {
			const viewer = await viewerOf(ctx);
			const oauth = await serverOf(ctx);
			await pending(oauth, viewer, id, ctx);
			const denied = await translated(() => oauth.deny(id));
			return { redirectTo: denied.redirectTo, grantId: null };
		},
		revokeConnectedApp: async (
			_: unknown,
			{ id }: { id: string },
			ctx: Ctx,
		) => {
			const viewer = await viewerOf(ctx);
			if (!(await (await serverOf(ctx)).grants.revoke(viewer, id))) {
				throw denial('NOT_FOUND', 'The connected application was not found');
			}
			return true;
		},
	};
}
