import { clientOf, type ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthGraphQLServer,
	OAuthResolver,
} from './types';

/** The viewer's queries: the consent screen's request and their connected applications. */
export function queryResolvers<Ctx extends OAuthGraphQLContext>(
	oauth: OAuthGraphQLServer,
	kit: ResolverKit<Ctx>,
): Record<string, OAuthResolver> {
	const { viewerOf, pending, appOf, label } = kit;
	return {
		oauthRequest: async (_: unknown, { id }: { id: string }, ctx: Ctx) => {
			const view = await pending(await viewerOf(ctx), id, ctx);
			return {
				id: view.requestId,
				client: clientOf(view.client.id, view.client.name),
				resource: view.resource,
				redirectUri: view.redirectUri,
				redirectHost: new URL(view.redirectUri).host,
				scopes: view.scopes.map(label),
				expiresAt: view.expiresAt.toISOString(),
			};
		},
		connectedApps: async (_: unknown, __: unknown, ctx: Ctx) =>
			(await oauth.grants.list(await viewerOf(ctx))).map(appOf),
	};
}
