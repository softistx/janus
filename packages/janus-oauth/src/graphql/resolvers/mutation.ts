import { denial, requireFresh } from '@softistx/janus-graphql';
import { isOAuthBound } from '../../server/bound';
import type { OAuthBound } from '../../store/types';
import { badInput, translated } from '../errors';
import type { ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolver,
	OAuthResolversOptions,
	OAuthViewer,
} from './types';

/** The object `approveOAuthRequest` binds the grant to, checked against `oauthResolvers({ bound })`. */
async function boundFor<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>['bound'],
	viewer: OAuthViewer,
	bound: OAuthBound | null | undefined,
	ctx: Ctx,
): Promise<OAuthBound | undefined> {
	if (bound === undefined || bound === null) {
		if (options?.required === true) {
			throw badInput('This consent must name the object it binds access to');
		}
		return undefined;
	}
	if (options === undefined) {
		throw badInput('This server does not bind access to an object');
	}
	if (!isOAuthBound(bound)) {
		throw badInput(
			'bound must be a type of 1 to 64 characters and an id of 1 to 200',
		);
	}
	const object = { type: bound.type, id: bound.id };
	if (!(await options.allowed(viewer, object, ctx))) throw denial('FORBIDDEN');
	return object;
}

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
				bound,
			}: {
				id: string;
				scopes?: readonly string[] | null;
				bound?: OAuthBound | null;
			},
			ctx: Ctx,
		) => {
			const user = await viewerOf(ctx);
			const session = await requireFresh(ctx, freshWithin);
			const oauth = await serverOf(ctx);
			await pending(oauth, user, id, ctx);
			const object = await boundFor(options.bound, user, bound, ctx);
			const approved = await translated(() =>
				oauth.approve({ via: 'session', user, session }, id, {
					...(scopes ? { scopes } : {}),
					...(object === undefined ? {} : { bound: object }),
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
