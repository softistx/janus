import { requireFresh } from '@softistx/janus-graphql';
import { OAuthError } from '../../server/errors';
import type { OAuthBound } from '../../store/types';
import {
	badInput,
	graphqlErrorOf,
	requestNotFound,
	translated,
} from '../errors';
import { beforeApprove, hasApprovalHook } from './approval';
import { boundFor } from './bound';
import { detailsJson, selectedDetails } from './details';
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
				authorizationDetails: detailsJson(view.authorizationDetails),
				expiresAt: view.expiresAt.toISOString(),
			};
		},
	};
}

interface ApproveArgs {
	readonly userCode: string;
	readonly scopes?: readonly string[] | null;
	readonly authorizationDetails?: string | null;
	readonly bound?: OAuthBound | null;
}

/**
 * Refused before the code is looked up, from the arguments alone, so a live
 * code and a dead one answer alike: `scopes: []` with no detail selected
 * allows nothing. A request that asked only for details is approved by
 * omitting `scopes`, or by `scopes: []` with a non-empty selection.
 */
function assertSomethingAllowed(
	scopes: readonly string[] | null | undefined,
	selection: readonly unknown[] | undefined,
): void {
	if (
		scopes?.length === 0 &&
		(selection === undefined || selection.length === 0)
	) {
		throw badInput(
			'allow at least one scope or authorization detail, or deny the request',
		);
	}
}

/** `approveDevice`'s refusals as GraphQL: every miss, an unasked scope or detail and an empty consent included, is `NOT_FOUND`. */
function approvalError(error: unknown): unknown {
	if (
		error instanceof OAuthError &&
		(error.code === 'invalid_scope' ||
			error.code === 'invalid_authorization_details')
	) {
		return requestNotFound();
	}
	return graphqlErrorOf(error);
}

function approveHandler<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	{ guarded, beforeLookup }: DeviceKit<Ctx>,
): OAuthResolver {
	const { freshWithin = '5m' } = options;
	return async (_: unknown, args: ApproveArgs, ctx: Ctx) => {
		const { userCode, scopes, authorizationDetails, bound } = args;
		const { viewer, oauth } = await guarded(ctx);
		const session = await requireFresh(ctx, freshWithin);
		const selection = selectedDetails(authorizationDetails);
		assertSomethingAllowed(scopes, selection);
		await beforeLookup(ctx);
		const object = await boundFor(options.bound, viewer, bound, ctx);
		let authn = {};
		if (hasApprovalHook(options)) {
			// The code is looked up here, after `beforeLookup` counted it: one count per call.
			const request = await translated(() => oauth.deviceRequest(userCode));
			if (request === null) throw requestNotFound();
			authn = await beforeApprove(options, {
				flow: 'device_code',
				viewer,
				request,
				scopes,
				selection,
				ctx,
			});
		}
		try {
			await oauth.approveDevice(
				{ via: 'session', user: viewer, session },
				userCode,
				{
					...(scopes ? { scopes } : {}),
					...(selection === undefined
						? {}
						: { authorizationDetails: selection }),
					...(object === undefined ? {} : { bound: object }),
					...authn,
				},
			);
		} catch (error) {
			throw approvalError(error);
		}
		return true;
	};
}

function deviceMutation<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	kit: DeviceKit<Ctx>,
): Record<string, OAuthResolver> {
	return {
		approveOAuthDeviceRequest: approveHandler(options, kit),
		denyOAuthDeviceRequest: async (
			_: unknown,
			{ userCode }: { userCode: string },
			ctx: Ctx,
		) => {
			const { oauth } = await kit.guarded(ctx);
			await kit.beforeLookup(ctx);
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
