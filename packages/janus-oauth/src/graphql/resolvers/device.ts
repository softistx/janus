import { requireFresh } from '@softistx/janus-graphql';
import { OAuthError } from '../../server/errors';
import type { OAuthBound } from '../../store/types';
import {
	badInput,
	graphqlErrorOf,
	requestNotFound,
	translated,
} from '../errors';
import { boundFor } from './bound';
import { clientOf, type ResolverKit } from './shared';
import type {
	OAuthGraphQLContext,
	OAuthResolver,
	OAuthResolversOptions,
} from './types';

/** What the three fields share: the viewer and server, and the user-code hook. */
function deviceKit<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
) {
	return {
		guarded: async (ctx: Ctx) => ({
			viewer: await kit.viewerOf(ctx),
			oauth: await kit.serverOf(ctx),
		}),
		beforeLookup: async (ctx: Ctx): Promise<void> => {
			await options.beforeUserCodeLookup?.(ctx);
		},
	};
}

type DeviceKit<Ctx extends OAuthGraphQLContext> = ReturnType<
	typeof deviceKit<Ctx>
>;

function deviceQuery<Ctx extends OAuthGraphQLContext>(
	{ guarded, beforeLookup }: DeviceKit<Ctx>,
	label: ResolverKit<Ctx>['label'],
): Record<string, OAuthResolver> {
	return {
		oauthDeviceRequest: async (
			_: unknown,
			{ userCode }: { userCode: string },
			ctx: Ctx,
		) => {
			const { oauth } = await guarded(ctx);
			await beforeLookup(ctx);
			const view = await translated(() => oauth.deviceRequest(userCode));
			if (view === null) throw requestNotFound();
			return {
				client: clientOf(view.client.id, view.client.name),
				resource: view.resource,
				scopes: view.scopes.map(label),
				expiresAt: view.expiresAt.toISOString(),
			};
		},
	};
}

function deviceMutation<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	{ guarded, beforeLookup }: DeviceKit<Ctx>,
): Record<string, OAuthResolver> {
	const { freshWithin = '5m' } = options;
	return {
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
			// Before the code is looked up: an empty list is the caller's mistake, not a miss.
			if (scopes?.length === 0) {
				throw badInput('allow at least one scope, or deny the request');
			}
			await beforeLookup(ctx);
			const object = await boundFor(options.bound, viewer, bound, ctx);
			try {
				await oauth.approveDevice(
					{ via: 'session', user: viewer, session },
					userCode,
					{
						...(scopes ? { scopes } : {}),
						...(object === undefined ? {} : { bound: object }),
					},
				);
			} catch (error) {
				// An unasked scope is a miss, as an unknown code: see `requestNotFound`.
				if (error instanceof OAuthError && error.code === 'invalid_scope') {
					throw requestNotFound();
				}
				throw graphqlErrorOf(error);
			}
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
	};
}

/**
 * The device grant's three fields. Every operation answers `NOT_FOUND` when
 * the code is unknown, lapsed or decided, when a scope was not asked for, and
 * when the server has no device grant (`unsupported_grant_type`).
 */
export function deviceResolvers<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: ResolverKit<Ctx>,
): {
	query: Record<string, OAuthResolver>;
	mutation: Record<string, OAuthResolver>;
} {
	const shared = deviceKit(options, kit);
	return {
		query: deviceQuery(shared, kit.label),
		mutation: deviceMutation(options, shared),
	};
}
