import { denial, requireFresh } from '@softistx/janus-graphql';
import type { OAuthBound } from '../../store/types';
import { translated } from '../errors';
import { boundFor } from './bound';
import { clientOf, type ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolver,
	OAuthResolversOptions,
} from './types';

/**
 * The device grant's three fields. Every operation answers `NOT_FOUND` when
 * the code is unknown, lapsed or decided, and when the server has no device
 * grant (`unsupported_grant_type`): nothing tells the cases apart.
 */
export function deviceResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
): {
	query: Record<string, OAuthResolver>;
	mutation: Record<string, OAuthResolver>;
} {
	const { freshWithin = '5m' } = options;
	const { viewerOf, serverOf, label } = kit;
	const guarded = async (ctx: Ctx) => {
		const viewer = await viewerOf(ctx);
		return { viewer, oauth: await serverOf(ctx) };
	};
	const notFound = () =>
		denial('NOT_FOUND', 'The device request was not found');
	const beforeLookup = async (ctx: Ctx): Promise<void> => {
		await options.beforeUserCodeLookup?.(ctx);
	};
	return {
		query: {
			oauthDeviceRequest: async (
				_: unknown,
				{ userCode }: { userCode: string },
				ctx: Ctx,
			) => {
				const { oauth } = await guarded(ctx);
				await beforeLookup(ctx);
				const view = await translated(() => oauth.deviceRequest(userCode));
				if (view === null) throw notFound();
				return {
					client: clientOf(view.client.id, view.client.name),
					resource: view.resource,
					scopes: view.scopes.map(label),
					expiresAt: view.expiresAt.toISOString(),
				};
			},
		},
		mutation: {
			approveOAuthDeviceRequest: async (
				_: unknown,
				{
					userCode,
					scopes,
					bound,
				}: {
					userCode: string;
					scopes?: readonly string[] | null;
					bound?: OAuthBound | null;
				},
				ctx: Ctx,
			) => {
				const { viewer, oauth } = await guarded(ctx);
				const session = await requireFresh(ctx, freshWithin);
				await beforeLookup(ctx);
				const object = await boundFor(options.bound, viewer, bound, ctx);
				await translated(() =>
					oauth.approveDevice(
						{ via: 'session', user: viewer, session },
						userCode,
						{
							...(scopes ? { scopes } : {}),
							...(object === undefined ? {} : { bound: object }),
						},
					),
				);
				return true;
			},
			denyOAuthDeviceRequest: async (
				_: unknown,
				{ userCode }: { userCode: string },
				ctx: Ctx,
			) => {
				const { oauth } = await guarded(ctx);
				await beforeLookup(ctx);
				await translated(() => oauth.denyDevice(userCode));
				return true;
			},
		},
	};
}
