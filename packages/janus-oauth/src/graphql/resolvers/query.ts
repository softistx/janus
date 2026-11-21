import { detailsJson } from './details';
import type { OAuthViewerQueryResolvers } from './results';
import { clientOf, type ResolverKit } from './shared';
import type { OAuthGraphQLContext } from './types';

/** The viewer's queries: the consent screen's request and their connected applications. */
export function queryResolvers<Ctx extends OAuthGraphQLContext>(
	kit: ResolverKit<Ctx>,
): OAuthViewerQueryResolvers<Ctx> {
	const { viewerOf, pending, appOf, label, serverOf } = kit;
	return {
		oauthRequest: async (_: unknown, { id }: { id: string }, ctx: Ctx) => {
			const viewer = await viewerOf(ctx);
			const view = await pending(await serverOf(ctx), viewer, id, ctx);
			return {
				id: view.requestId,
				client: clientOf(view.client.id, view.client.name),
				resource: view.resource,
				redirectUri: view.redirectUri,
				redirectHost: new URL(view.redirectUri).host,
				scopes: view.scopes.map(label),
				authorizationDetails: detailsJson(view.authorizationDetails),
				acrValues: view.acrValues,
				maxAge: view.maxAge,
				prompt: view.prompt,
				loginHint: view.loginHint,
				expiresAt: view.expiresAt.toISOString(),
			};
		},
		connectedApps: async (_: unknown, { bound }, ctx: Ctx) => {
			const viewer = await viewerOf(ctx);
			const grants = (await serverOf(ctx)).grants;
			const listed = await grants.list(
				viewer,
				bound === undefined || bound === null ? {} : { bound },
			);
			return listed.map(appOf);
		},
	};
}
