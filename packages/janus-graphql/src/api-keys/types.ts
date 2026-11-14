/** The types of the API key resolvers: the surface they call, their options, and their answers. */

import type { ApiKey, ApiKeyBound, ApiKeysApi } from '@softistx/janus';

/** The user as these resolvers read one. */
export type AnyUser = { readonly type: string; readonly id: string };

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/**
 * What `janus()` answered, as these resolvers read it: the `apiKeys` surface,
 * which exists only for an instance configured with `apiKeys`. Binding keys
 * needs a store with the `bound` capability (`listBound`); `get` reads one key by id.
 */
export interface ApiKeysAuth {
	readonly apiKeys: Pick<
		ApiKeysApi<AnyUser, string>['apiKeys'],
		'create' | 'get' | 'list' | 'listBound' | 'revoke'
	>;
}

/** The lifetimes a new key may have, in days, and the default. */
export interface ApiKeyLifetimes {
	/**
	 * The choices, in whole days (`[30, 90, 365]`). Each must be one of the
	 * lifetimes `janus({ apiKeys: { lifetimes } })` configures (`'30d'`…),
	 * else the core refuses the key with `API_KEY_INVALID`.
	 */
	readonly days: readonly [number, ...number[]];
	/** The one `createApiKey` takes when `lifetimeDays` is absent: one of `days`. */
	readonly default: number;
}

/** What every `authorize` hook is told: who asks, and the object the call is about. */
export interface ApiKeySubjectBase {
	readonly user: AnyUser;
	/** The object `bound` answered, or `null` when keys are not bound (or this request names none). */
	readonly bound: ApiKeyBound | null;
}

/** What `authorize.create` is asked about. */
export interface ApiKeyCreateSubject extends ApiKeySubjectBase {
	readonly input: {
		readonly name: string;
		/** The lifetime asked for, or the default when absent. */
		readonly lifetimeDays: number;
		/** The scopes asked for, `null` for an unscoped key: refuse those the caller may not grant. */
		readonly scopes: readonly string[] | null;
	};
}

/** What `authorize.list` is asked about. */
export interface ApiKeyListSubject extends ApiKeySubjectBase {
	/** `false` for `apiKeys` (the user's own), `true` for `boundApiKeys` (every key bound to `bound`). */
	readonly every: boolean;
	/** The arguments the query gave, only those present. */
	readonly page: { readonly limit?: number; readonly after?: string };
}

/** What `authorize.revoke` is asked about. */
export interface ApiKeyRevokeSubject extends ApiKeySubjectBase {
	/**
	 * The stored key, read before authorizing; absent when the id names none
	 * the call may reach (the answer is then `NOT_FOUND` whatever the hook says).
	 */
	readonly key?: ApiKey;
	/** Whether `key` is the user's own; absent with `key`. */
	readonly own?: boolean;
}

/**
 * Who may do what: **the only guard there is**. Each hook answers `true` to
 * let the call through; `false` answers `NOT_FOUND`, so an object's existence
 * is not revealed; a thrown `GraphQLError` is answered as it is (a step-up, a
 * `denial('FORBIDDEN')` for a scope beyond the caller's role).
 *
 * The hooks are methods so that `ctx` may be typed as the application's
 * context (`YogaInitialContext & JanusContext<typeof auth, typeof access>`),
 * which `can(ctx, …)` reads: the resolvers hand on the context Yoga gave them.
 */
export interface ApiKeysAuthorize {
	create(
		subject: ApiKeyCreateSubject,
		ctx: Context,
	): boolean | Promise<boolean>;
	list(subject: ApiKeyListSubject, ctx: Context): boolean | Promise<boolean>;
	revoke(
		subject: ApiKeyRevokeSubject,
		ctx: Context,
	): boolean | Promise<boolean>;
}

export interface ApiKeysResolversOptions<A extends ApiKeysAuth = ApiKeysAuth> {
	/** What `janus()` answered; its instance needs `apiKeys`. */
	readonly auth: A;
	/** The lifetimes `createApiKey` offers, in days, and its default. */
	readonly lifetimes: ApiKeyLifetimes;
	/** Who may create, list and revoke. Required: the core authorises nobody. */
	readonly authorize: ApiKeysAuthorize;
	/**
	 * The object a call is about, for an application that binds each key to
	 * one (a workspace, an account): `asked` is the field's `boundTo`
	 * argument, or `null` when absent, and the context may name it instead
	 * (a header, the route). Answer `null` for no object: an `asked` id then
	 * answers `NOT_FOUND`, and without one the call is about unbound keys.
	 * Absent, keys are never bound and a `boundTo` answers `NOT_FOUND`. A
	 * thrown `GraphQLError` is answered as it is.
	 */
	bound?(
		asked: string | null,
		ctx: Context,
	): ApiKeyBound | null | Promise<ApiKeyBound | null>;
}

type Resolver<Args, Out> = (
	parent: unknown,
	args: Args,
	ctx: Context,
) => Promise<Out>;

/** A key as the schema's fields read it, timestamps as ISO-8601 strings. */
export interface ApiKeyOut {
	readonly id: string;
	readonly userId: string;
	readonly name: string;
	readonly prefix: string;
	readonly scopes: readonly string[] | null;
	readonly bound: ApiKeyBound | null;
	readonly status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
	readonly createdAt: string;
	readonly expiresAt: string;
	readonly lastUsedAt: string | null;
	readonly revokedAt: string | null;
}

export interface ApiKeyPageOut {
	readonly items: readonly ApiKeyOut[];
	readonly nextCursor: string | null;
}

export interface CreatedApiKeyOut {
	readonly apiKey: ApiKeyOut;
	readonly secret: string;
}

type PageArgs = {
	readonly boundTo?: string | null;
	readonly limit?: number | null;
	readonly after?: string | null;
};

/** The resolver map, keyed as `createSchema` expects. */
export interface ApiKeysResolvers {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Query: {
		readonly apiKeys: Resolver<PageArgs, ApiKeyPageOut>;
		readonly boundApiKeys: Resolver<PageArgs, ApiKeyPageOut>;
		readonly apiKeyLifetimes: Resolver<Record<never, never>, ApiKeyLifetimes>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Mutation: {
		readonly createApiKey: Resolver<
			{
				readonly name: string;
				readonly lifetimeDays?: number | null;
				readonly scopes?: readonly string[] | null;
				readonly boundTo?: string | null;
			},
			CreatedApiKeyOut
		>;
		readonly revokeApiKey: Resolver<
			{ readonly id: string; readonly boundTo?: string | null },
			ApiKeyOut
		>;
	};
}
