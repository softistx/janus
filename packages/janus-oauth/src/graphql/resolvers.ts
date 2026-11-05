/**
 * The resolvers of `oauthTypeDefs`: the consent screen's query and decisions,
 * and the viewer's connected applications, on `@softistx/janus-graphql`'s guards.
 */

import type { Duration, Principal, Session } from '@softistx/janus';
import { denial, requireFresh, requireUser } from '@softistx/janus-graphql';
import type { AuthorizationView } from '../server/authorize';
import type { OAuthServer } from '../server/create';
import type { OAuthGrantView } from '../server/grants';
import { translated } from './errors';

/** The part of the GraphQL context the resolvers read: what `useJanus()` puts there. */
export interface OAuthGraphQLContext {
	readonly janus: {
		user(): Promise<{ readonly id: string; readonly type: string } | null>;
		session(): Promise<Session | null>;
		principal?(): Promise<Principal<{ readonly id: string }> | null>;
	};
}

/** The part of `createOAuthServer()`'s result the resolvers call. */
export type OAuthGraphQLServer = Pick<
	OAuthServer,
	'request' | 'approve' | 'deny' | 'grants'
>;

/** Who is looking, as the hooks see them. */
export interface OAuthViewer {
	readonly id: string;
	readonly type: string;
}

export interface OAuthResolversOptions<
	Ctx extends OAuthGraphQLContext = OAuthGraphQLContext,
> {
	/** What `createOAuthServer()` answered. */
	readonly oauth: OAuthGraphQLServer;
	/**
	 * How recently the session must have proved who it is to approve a request:
	 * a duration with its unit. Older is `STEP_UP_REQUIRED`, which the
	 * application's step-up answers. Default `'5m'`.
	 */
	readonly freshWithin?: Exclude<Duration, number>;
	/** Only a user of this type reaches the fields; another is `FORBIDDEN`. Default: any. */
	readonly userType?: string;
	/** A label per scope name, for the consent screen. A scope without one is labelled by its name. */
	readonly scopeLabels?: Readonly<Record<string, string>>;
	/**
	 * Whether this viewer may see and decide this pending request. A pending
	 * request is created by an anonymous `/authorize` and names no account, so
	 * the package cannot tell whose it is: bind it yourself (a cookie set at
	 * `/authorize`, for instance) and answer here. `false` is `NOT_FOUND`, as
	 * an unknown request. Default: any signed-in viewer holding the id.
	 */
	readonly ownsRequest?: (
		viewer: OAuthViewer,
		request: AuthorizationView,
		ctx: Ctx,
	) => boolean | Promise<boolean>;
	/**
	 * Turns on `adminConnectedApps` and `adminRevokeConnectedApp`: answers
	 * whether this viewer may manage this account's grants — a permission
	 * check of yours, such as `can(ctx, 'manage', { type: 'account', id })`.
	 * `false` is `FORBIDDEN`. Put `oauthAdminTypeDefs` in the schema with it.
	 */
	readonly admin?: (
		viewer: OAuthViewer,
		target: { readonly userId: string },
		ctx: Ctx,
	) => boolean | Promise<boolean>;
	/**
	 * How recently the session must have proved who it is for
	 * `adminRevokeConnectedApp`, a duration with its unit: an older session is
	 * `STEP_UP_REQUIRED`, which the application's step-up answers. Checked after
	 * `admin`, so a viewer without the permission still gets `FORBIDDEN`.
	 * `adminConnectedApps` (read-only) and the viewer's own `revokeConnectedApp`
	 * never ask. Default: none.
	 */
	readonly adminFreshWithin?: Exclude<Duration, number>;
}

interface Scope {
	readonly name: string;
	readonly label: string;
}

/** The `OAuthClient` of the schema, from a client id and its name. */
function clientOf(id: string, name: string | null) {
	const url = httpUrl(id);
	return {
		id,
		name: name ?? id,
		url: url?.href ?? null,
		host: url?.host ?? null,
	};
}

function httpUrl(value: string): URL | null {
	try {
		const url = new URL(value);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
	} catch {
		return null;
	}
}

/** The resolver map of `oauthTypeDefs` (and of `oauthAdminTypeDefs` with `admin`). */
export interface OAuthResolvers {
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Query: Record<string, (...args: never[]) => Promise<unknown>>;
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Mutation: Record<string, (...args: never[]) => Promise<unknown>>;
}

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
	const {
		oauth,
		freshWithin = '5m',
		userType,
		scopeLabels = {},
		ownsRequest,
		admin,
		adminFreshWithin,
	} = options;
	const label = (name: string): Scope => ({
		name,
		label: scopeLabels[name] ?? name,
	});
	const viewerOf = (ctx: Ctx): Promise<OAuthViewer> =>
		requireUser(ctx, userType === undefined ? {} : { type: userType });
	const pending = async (
		viewer: OAuthViewer,
		id: string,
		ctx: Ctx,
	): Promise<AuthorizationView> => {
		const found = await oauth.request(id);
		if (
			found === null ||
			(ownsRequest !== undefined && !(await ownsRequest(viewer, found, ctx)))
		) {
			throw denial('NOT_FOUND', 'The authorization request was not found');
		}
		return found;
	};
	const appOf = (grant: OAuthGrantView) => ({
		id: grant.id,
		client: clientOf(grant.clientId, grant.clientName),
		resource: grant.resource,
		scopes: grant.scopes.map(label),
		createdAt: grant.createdAt.toISOString(),
		updatedAt: grant.updatedAt.toISOString(),
	});
	const adminOf = async (ctx: Ctx, userId: string): Promise<void> => {
		const viewer = await viewerOf(ctx);
		if (admin === undefined || !(await admin(viewer, { userId }, ctx))) {
			throw denial('FORBIDDEN');
		}
	};

	const query: Record<string, (...args: never[]) => Promise<unknown>> = {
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
	const mutation: Record<string, (...args: never[]) => Promise<unknown>> = {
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
	if (admin !== undefined) {
		query['adminConnectedApps'] = async (
			_: unknown,
			{ userId }: { userId: string },
			ctx: Ctx,
		) => {
			await adminOf(ctx, userId);
			return (await oauth.grants.list({ id: userId })).map(appOf);
		};
		mutation['adminRevokeConnectedApp'] = async (
			_: unknown,
			{ userId, id }: { userId: string; id: string },
			ctx: Ctx,
		) => {
			await adminOf(ctx, userId);
			if (adminFreshWithin !== undefined) {
				await requireFresh(ctx, adminFreshWithin);
			}
			if (!(await oauth.grants.revoke({ id: userId }, id))) {
				throw denial('NOT_FOUND', 'The connected application was not found');
			}
			return true;
		};
	}
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	return { Query: query, Mutation: mutation };
}
