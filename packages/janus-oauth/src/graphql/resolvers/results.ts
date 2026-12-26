import type { GraphQLResolveInfo } from 'graphql';
import type { OAuthBound } from '../../store/types';
import type { OAuthGraphQLContext } from './types';

/** The `OAuthClient` of the schema. */
export interface OAuthClientView {
	readonly id: string;
	readonly name: string;
	readonly url: string | null;
	readonly host: string | null;
}

/** The `OAuthScope` of the schema: a scope and its label for the consent screen. */
export interface OAuthScopeView {
	readonly name: string;
	readonly label: string;
}

/** The `OAuthRequest` the consent screen shows. */
export interface OAuthRequestView {
	readonly id: string;
	readonly client: OAuthClientView;
	readonly resource: string;
	readonly redirectUri: string;
	readonly redirectHost: string;
	readonly scopes: readonly OAuthScopeView[];
	/** The details the client asked for, as a JSON array string; `null` for none. */
	readonly authorizationDetails: string | null;
	readonly acrValues: readonly string[];
	readonly maxAge: number | null;
	readonly prompt: readonly string[];
	readonly loginHint: string | null;
	/** ISO-8601. */
	readonly expiresAt: string;
}

/** The `OAuthConnectedApp` of the schema: one grant of the viewer. */
export interface OAuthConnectedAppView {
	readonly id: string;
	readonly client: OAuthClientView;
	readonly resource: string;
	readonly scopes: readonly OAuthScopeView[];
	readonly authorizationDetails: string | null;
	/** `true` when the stored authorization details cannot be read. */
	readonly detailsUnreadable: boolean;
	/** ISO-8601. */
	readonly createdAt: string;
	/** ISO-8601. */
	readonly updatedAt: string;
	readonly bound: OAuthBound | null | undefined;
}

/** The `OAuthDeviceRequest` the verification page shows. */
export interface OAuthDeviceRequestView {
	readonly client: OAuthClientView;
	readonly resource: string;
	readonly scopes: readonly OAuthScopeView[];
	readonly authorizationDetails: string | null;
	/** ISO-8601. */
	readonly expiresAt: string;
}

/** The `OAuthDecision` an approval or a denial answers: where to send the user next. */
export interface OAuthDecisionView {
	readonly redirectTo: string;
	/** The grant an approval made; `null` (or absent) for a denial. */
	readonly grantId?: string | null | undefined;
}

/**
 * One field's resolver, as GraphQL calls it: `(parent, args, context, info)`.
 * A host may wrap one and call it with typed arguments.
 */
export type OAuthFieldResolver<Args, Result, Ctx = OAuthGraphQLContext> = (
	parent: unknown,
	args: Args,
	ctx: Ctx,
	info: GraphQLResolveInfo,
) => Promise<Result>;

/** The arguments of `approveOAuthRequest`. */
export interface ApproveOAuthRequestArgs {
	readonly id: string;
	readonly scopes?: readonly string[] | null | undefined;
	/** A JSON array string of the details to allow. */
	readonly authorizationDetails?: string | null | undefined;
	readonly bound?: OAuthBound | null | undefined;
}

/** The arguments of `approveOAuthDeviceRequest`. */
export interface ApproveOAuthDeviceRequestArgs {
	readonly userCode: string;
	readonly scopes?: readonly string[] | null | undefined;
	readonly authorizationDetails?: string | null | undefined;
	readonly bound?: OAuthBound | null | undefined;
}

/** The viewer's query fields. */
export type OAuthViewerQueryResolvers<Ctx = OAuthGraphQLContext> = {
	readonly oauthRequest: OAuthFieldResolver<
		{ readonly id: string },
		OAuthRequestView,
		Ctx
	>;
	readonly connectedApps: OAuthFieldResolver<
		{ readonly bound?: OAuthBound | null | undefined },
		OAuthConnectedAppView[],
		Ctx
	>;
};

/** The device grant's query field. */
export type OAuthDeviceQueryResolvers<Ctx = OAuthGraphQLContext> = {
	readonly oauthDeviceRequest: OAuthFieldResolver<
		{ readonly userCode: string },
		OAuthDeviceRequestView,
		Ctx
	>;
};

/** The viewer's mutation fields. */
export type OAuthViewerMutationResolvers<Ctx = OAuthGraphQLContext> = {
	readonly approveOAuthRequest: OAuthFieldResolver<
		ApproveOAuthRequestArgs,
		OAuthDecisionView,
		Ctx
	>;
	readonly denyOAuthRequest: OAuthFieldResolver<
		{ readonly id: string },
		OAuthDecisionView,
		Ctx
	>;
	readonly revokeConnectedApp: OAuthFieldResolver<
		{ readonly id: string },
		boolean,
		Ctx
	>;
};

/** The device grant's mutation fields. */
export type OAuthDeviceMutationResolvers<Ctx = OAuthGraphQLContext> = {
	readonly approveOAuthDeviceRequest: OAuthFieldResolver<
		ApproveOAuthDeviceRequestArgs,
		boolean,
		Ctx
	>;
	readonly denyOAuthDeviceRequest: OAuthFieldResolver<
		{ readonly userCode: string },
		boolean,
		Ctx
	>;
};

/** The fields `admin` turns on. */
export type OAuthAdminResolvers<Ctx = OAuthGraphQLContext> = {
	readonly query: {
		readonly adminConnectedApps: OAuthFieldResolver<
			{ readonly userId: string },
			OAuthConnectedAppView[],
			Ctx
		>;
	};
	readonly mutation: {
		readonly adminRevokeConnectedApp: OAuthFieldResolver<
			{ readonly userId: string; readonly id: string },
			boolean,
			Ctx
		>;
	};
};

/**
 * The resolver map of `oauthTypeDefs` (and of `oauthAdminTypeDefs` with
 * `admin`): every field typed as a GraphQL resolver. The admin fields are
 * present only when `admin` is set.
 */
export type OAuthResolvers<Ctx = OAuthGraphQLContext> = {
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Query: OAuthViewerQueryResolvers<Ctx> &
		OAuthDeviceQueryResolvers<Ctx> &
		Partial<OAuthAdminResolvers<Ctx>['query']>;
	// biome-ignore lint/style/useNamingConvention: GraphQL type names
	readonly Mutation: OAuthViewerMutationResolvers<Ctx> &
		OAuthDeviceMutationResolvers<Ctx> &
		Partial<OAuthAdminResolvers<Ctx>['mutation']>;
};
