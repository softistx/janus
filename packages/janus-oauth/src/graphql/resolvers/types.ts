import type { Duration, Principal, Session } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { AuthorizationView } from '../../server/authorize';
import type { OAuthServer } from '../../server/create';
import type { ApproveOptions } from '../../server/decide';
import type { OAuthBound } from '../../store/types';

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
	| 'request'
	| 'approve'
	| 'deny'
	| 'grants'
	| 'deviceRequest'
	| 'approveDevice'
	| 'denyDevice'
>;

/** Picks the server a request is for; it may be async. A failure rejects the field. */
export type OAuthServerOf<
	Ctx extends OAuthGraphQLContext = OAuthGraphQLContext,
> = (ctx: Ctx) => OAuthGraphQLServer | Promise<OAuthGraphQLServer>;

/** What `beforeApprove` is shown of the pending request, in either flow. */
export interface OAuthApprovalRequest {
	readonly client: { readonly id: string; readonly name: string };
	readonly resource: string;
	/** The scopes the client asked for. */
	readonly scopes: readonly string[];
	/** The authorization details the client asked for, validated: `[]` for none. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	readonly expiresAt: Date;
	/** `acr_values` the client asked for, in the authorization-code flow (`[]` for none); absent in the device flow. */
	readonly acrValues?: readonly string[];
	/** `max_age` the client asked for (seconds), `null` for none; absent in the device flow. */
	readonly maxAge?: number | null;
	/** `prompt` values the client asked for, in the authorization-code flow (`[]` for none); absent in the device flow. */
	readonly prompt?: readonly string[];
	/** `login_hint` the client sent, `null` for none; absent in the device flow. */
	readonly loginHint?: string | null;
}

/** What `beforeApprove` receives: the approval about to be made. */
export interface OAuthApproval {
	/** `authorization_code` for `approveOAuthRequest`, `device_code` for `approveOAuthDeviceRequest`. */
	readonly flow: 'authorization_code' | 'device_code';
	/** The signed-in viewer approving. */
	readonly viewer: OAuthViewer;
	/** The pending request, as the consent screen showed it. */
	readonly request: OAuthApprovalRequest;
	/** The scopes the viewer allows; `undefined` allows all of `request.scopes`. */
	readonly scopes?: readonly string[];
	/** The details the viewer allows (a subset of `request.authorizationDetails`); `undefined` allows all of them. */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** What `approveOptions` may answer: the authentication facts of `ApproveOptions`. */
export type OAuthApproveOptions = Pick<
	ApproveOptions,
	'amr' | 'acr' | 'authTime'
>;

/** Who is looking, as the hooks see them. */
export interface OAuthViewer {
	readonly id: string;
	readonly type: string;
}

export interface OAuthResolversOptions<
	Ctx extends OAuthGraphQLContext = OAuthGraphQLContext,
> {
	/**
	 * What `createOAuthServer()` answered, or a function of the request's
	 * context that picks the server of the request: with several issuers in one
	 * process, `(ctx) => issuers.serverFor(ctx.request)` (and throw or answer
	 * `NOT_FOUND` yourself when it is `null`). Called once per field resolved,
	 * after the viewer is known to be signed in.
	 */
	readonly oauth: OAuthGraphQLServer | OAuthServerOf<Ctx>;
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
	/**
	 * Turns on `approveOAuthRequest(bound:)`: the object the consent binds the
	 * grant to, such as the workspace the viewer picked. Without it, a `bound`
	 * argument is `BAD_USER_INPUT`. The server's store needs the `bound`
	 * capability (`listBoundGrants`).
	 */
	readonly bound?: OAuthBoundOptions<Ctx>;
	/**
	 * Runs before every user-code lookup: `oauthDeviceRequest`,
	 * `approveOAuthDeviceRequest` and `denyOAuthDeviceRequest`, once the viewer
	 * is known to be signed in and before the store is read. The user code is
	 * short and typed by hand, so rate-limit the guesses here (per viewer, per
	 * IP): throw a GraphQL error and it reaches the client unchanged, the store
	 * unread. Written as a method so an application can type `ctx` as its own
	 * context.
	 */
	beforeUserCodeLookup?(ctx: Ctx): void | Promise<void>;
	/**
	 * Runs once before each approval, `approveOAuthRequest` and
	 * `approveOAuthDeviceRequest`, after the viewer, the fresh session, the
	 * selection and `bound` are checked and the pending request is read, and
	 * before anything is decided. Throw to refuse: a GraphQL error reaches the
	 * client unchanged, an `OAuthError` of code `invalid_authorization_details`
	 * or `invalid_scope` is `BAD_USER_INPUT` (400), any other `OAuthError` is
	 * `NOT_FOUND`. The request stays pending, so the viewer can still deny it.
	 * Not called for an unknown request or code. Written as a method so an
	 * application can type `ctx` as its own context.
	 */
	beforeApprove?(approval: OAuthApproval, ctx: Ctx): void | Promise<void>;
	/**
	 * Runs once per approval, right after `beforeApprove`, with the same
	 * arguments, and answers how the viewer authenticated: `amr`, `acr` and
	 * `authTime`, passed to `approve` / `approveDevice` (so the code, the
	 * tokens and the ID token carry them). May be async; `undefined` keeps the
	 * default (`authTime` from the session). A throw is mapped like
	 * `beforeApprove`'s. Written as a method so an application can type `ctx`
	 * as its own context.
	 */
	approveOptions?(
		approval: OAuthApproval,
		ctx: Ctx,
	): OAuthApproveOptions | undefined | Promise<OAuthApproveOptions | undefined>;
}

/** `oauthResolvers({ bound })`: who may bind a grant to what. */
export interface OAuthBoundOptions<
	Ctx extends OAuthGraphQLContext = OAuthGraphQLContext,
> {
	/**
	 * Whether this viewer may bind access to this object — a membership check
	 * of yours, such as `can(ctx, 'use', bound)`. `false` is `FORBIDDEN`.
	 */
	readonly allowed: (
		viewer: OAuthViewer,
		bound: OAuthBound,
		ctx: Ctx,
	) => boolean | Promise<boolean>;
	/** Every approval names an object: one without `bound` is `BAD_USER_INPUT`. Default `false`. */
	readonly required?: boolean;
}

/** The resolver map of `oauthTypeDefs` (and of `oauthAdminTypeDefs` with `admin`). */
export interface OAuthResolvers {
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Query: Record<string, OAuthResolver>;
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Mutation: Record<string, OAuthResolver>;
}

/** One field's resolver. */
export type OAuthResolver = (...args: never[]) => Promise<unknown>;
