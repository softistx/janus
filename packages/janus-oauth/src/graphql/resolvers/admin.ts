import { denial, requireFresh } from '@softistx/janus-graphql';
import type { ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolver,
	OAuthResolversOptions,
} from './types';

/** The fields `admin` turns on: another account's connected applications, listed and revoked. */
export function adminResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
): {
	query: Record<string, OAuthResolver>;
	mutation: Record<string, OAuthResolver>;
} {
	const { adminFreshWithin } = options;
	const { adminOf, appOf, serverOf } = kit;
	return {
		query: {
			adminConnectedApps: async (
				_: unknown,
				{ userId }: { userId: string },
				ctx: Ctx,
			) => {
				await adminOf(ctx, userId);
				const oauth = await serverOf(ctx);
				return (await oauth.grants.list({ id: userId })).map(appOf);
			},
		},
		mutation: {
			adminRevokeConnectedApp: async (
				_: unknown,
				{ userId, id }: { userId: string; id: string },
				ctx: Ctx,
			) => {
				await adminOf(ctx, userId);
				if (adminFreshWithin !== undefined) {
					await requireFresh(ctx, adminFreshWithin);
				}
				const oauth = await serverOf(ctx);
				if (!(await oauth.grants.revoke({ id: userId }, id))) {
					throw denial('NOT_FOUND', 'The connected application was not found');
				}
				return true;
			},
		},
	};
}
