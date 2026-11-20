/**
 * The types of the social resolvers: the part of `janus()`'s answer they
 * call, their options, and the resolver map they return.
 */

import type {
	Session,
	SocialCompleted,
	SocialFlowStart,
	SocialLink,
} from '@softistx/janus';

/** The user as these resolvers read one. */
export type AnyUser = { readonly type: string; readonly id: string };

/**
 * The part of `janus()`'s answer these resolvers call: `social`, the session
 * `cookie` and `authenticate`. Loosely typed on purpose: the providers and
 * types of your instance narrow its own calls.
 */
export interface SocialAuth {
	authenticate(
		request: Request,
		options?: { readonly type?: string },
	): Promise<{
		readonly via: 'session';
		readonly user: AnyUser;
		readonly session: Session;
		readonly token: string;
		readonly renewed: boolean;
	} | null>;
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
	readonly social: {
		start(options: {
			readonly provider: string;
			readonly returnTo?: string;
			readonly type?: string;
		}): Promise<SocialFlowStart>;
		link(
			current: {
				readonly via: 'session';
				readonly user: AnyUser;
				readonly session: Session;
				readonly token: string;
				readonly renewed: boolean;
			},
			options: { readonly provider: string; readonly returnTo?: string },
		): Promise<SocialFlowStart>;
		complete(input: {
			readonly callback: URLSearchParams;
			readonly flow: string;
			readonly current?: { readonly user: { readonly id: string } } | null;
		}): Promise<SocialCompleted<AnyUser>>;
		unlink(
			user: { readonly id: string },
			link: { readonly provider: string; readonly accountId: string },
		): Promise<boolean>;
		list(user: { readonly id: string }): Promise<readonly SocialLink[]>;
	};
}

/**
 * `auth` as `socialResolvers()` takes it: the instance, or a function of the
 * GraphQL context answering the instance that serves the request (`null` or
 * `undefined` for none), as {@link PasskeyAuthSource} does.
 */
export type SocialAuthSource<A = SocialAuth, Ctx = Context> =
	| A
	| ((ctx: Ctx) => A | null | undefined | Promise<A | null | undefined>);

/** What `socialResolvers()` takes. */
export interface SocialResolversOptions {
	/**
	 * What `janus()` answered (the `social` surface needs a user type with
	 * `social`), or a function of the GraphQL context answering the instance
	 * that serves the request. `null`, `undefined` or an instance with no
	 * `social` is refused with `UNAUTHENTICATED`.
	 */
	readonly auth: SocialAuthSource;
	/**
	 * The user type that signs in, links and lists. Needed when several user
	 * types configure `social`; it also limits `socialLinks`, `linkSocial` and
	 * `unlinkSocial` to that type's users.
	 */
	readonly type?: string;
	/**
	 * Answer the session token in `SocialSignedIn.token` instead of setting
	 * the session cookie, for a backend-for-frontend that keeps the token in
	 * its own cookie and forwards it as `Authorization: Bearer`. Off by
	 * default: the cookie is set and `token` is null.
	 */
	readonly answerToken?: boolean;
	/**
	 * Binds the provider's callback to the connection whose callback URL
	 * received it: answer `connections.callback(id, callback)` of
	 * `@softistx/janus-social`. Needed for a connection whose `redirectUri`
	 * is a function, which refuses an unbound callback. Called by
	 * `socialSignInComplete` with the parsed callback query, the mutation's
	 * arguments and the GraphQL context; the copy it answers is handed to
	 * `social.complete` as it is. Take the id from your callback route (a
	 * header or context value your BFF sets from the URL it received), never
	 * from the flow or the browser's own claim. Default: no binding.
	 */
	readonly bindCallback?: (
		callback: URLSearchParams,
		from: {
			readonly args: { readonly callbackUrl: string; readonly flow: string };
			readonly ctx: Context;
		},
	) => URLSearchParams | Promise<URLSearchParams>;
}

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** The resolver map, keyed as `createSchema` expects. */
export interface SocialResolvers {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Query: {
		readonly socialLinks: (
			parent: unknown,
			args: unknown,
			ctx: Context,
		) => Promise<readonly LinkOut[]>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Mutation: {
		readonly socialSignInStart: (
			parent: unknown,
			args: { readonly provider: string; readonly returnTo?: string | null },
			ctx?: Context,
		) => Promise<FlowOut>;
		readonly socialSignInComplete: (
			parent: unknown,
			args: { readonly callbackUrl: string; readonly flow: string },
			ctx: Context,
		) => Promise<CompletedOut>;
		readonly linkSocial: (
			parent: unknown,
			args: { readonly provider: string; readonly returnTo?: string | null },
			ctx: Context,
		) => Promise<FlowOut>;
		readonly unlinkSocial: (
			parent: unknown,
			args: { readonly provider: string; readonly accountId: string },
			ctx: Context,
		) => Promise<boolean>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly SocialSignInResult: {
		// biome-ignore lint/style/useNamingConvention: GraphQL's own name for a union's resolver.
		readonly __resolveType: (result: CompletedOut) => string;
	};
}

export interface LinkOut {
	readonly provider: string;
	readonly accountId: string;
	readonly email: string | null;
	readonly linkedAt: string;
}

export interface FlowOut {
	readonly url: string;
	readonly flow: string;
	readonly expiresAt: string;
}

export type CompletedOut =
	| {
			readonly status: 'signedIn';
			/** For a `user` field of your own on `SocialSignedIn`. */
			readonly user: AnyUser;
			/** The session token with `answerToken`, else null. */
			readonly token: string | null;
			readonly userId: string;
			readonly expiresAt: string;
			readonly created: boolean;
			readonly linked: boolean;
			readonly replaced: boolean;
			readonly newDevice: boolean;
			readonly returnTo: string | null;
	  }
	| {
			readonly status: 'secondFactor';
			readonly challenge: string;
			readonly expiresAt: string;
			readonly methods: readonly string[];
			readonly passkeyOptions: string | null;
			readonly returnTo: string | null;
	  }
	| {
			readonly status: 'linked';
			readonly link: LinkOut;
			readonly returnTo: string | null;
	  };
