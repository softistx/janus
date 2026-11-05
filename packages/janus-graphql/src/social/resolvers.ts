/**
 * The resolvers of the social SDL: `Query.socialLinks`, the four
 * `Mutation` fields and the result union's `__resolveType`. The flow is the
 * caller's to keep (the BFF's own cookie): nothing here sets a flow cookie.
 * A completed sign-in sets the session cookie through `useJanus()`'s
 * `onResponse`, as a renewed one is.
 */

import type {
	Session,
	SocialCompleted,
	SocialFlowStart,
	SocialLink,
} from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { denial, rethrown } from '../errors';
import { requireUser } from '../helpers';
import { sendCookie } from '../renewal';

/** The user as these resolvers read one. */
type AnyUser = { readonly type: string; readonly id: string };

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

/** What `socialResolvers()` takes. */
export interface SocialResolversOptions {
	/** What `janus()` answered; the `social` surface needs a user type with `social`. */
	readonly auth: SocialAuth;
	/**
	 * The user type that signs in, links and lists. Needed when several user
	 * types configure `social`; it also limits `socialLinks`, `linkSocial` and
	 * `unlinkSocial` to that type's users.
	 */
	readonly type?: string;
}

/** A GraphQL context as these resolvers read it. */
interface Context {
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

interface LinkOut {
	readonly provider: string;
	readonly accountId: string;
	readonly email: string | null;
	readonly linkedAt: string;
}

interface FlowOut {
	readonly url: string;
	readonly flow: string;
	readonly expiresAt: string;
}

type CompletedOut =
	| {
			readonly status: 'signedIn';
			/** For a `user` field of your own on `SocialSignedIn`. */
			readonly user: AnyUser;
			readonly userId: string;
			readonly expiresAt: string;
			readonly created: boolean;
			readonly linked: boolean;
			readonly newDevice: boolean;
			readonly returnTo: string | null;
	  }
	| {
			readonly status: 'secondFactor';
			readonly challenge: string;
			readonly expiresAt: string;
			readonly returnTo: string | null;
	  }
	| {
			readonly status: 'linked';
			readonly link: LinkOut;
			readonly returnTo: string | null;
	  };

const linkOut = (link: SocialLink): LinkOut => ({
	provider: link.provider,
	accountId: link.accountId,
	email: link.email,
	linkedAt: link.linkedAt.toISOString(),
});

const flowOut = (start: SocialFlowStart): FlowOut => ({
	url: start.url,
	flow: start.flow,
	expiresAt: start.expiresAt.toISOString(),
});

/** The request: social flows are HTTP, so a context with none is a wiring mistake. */
function requestOf(ctx: Context | undefined): Request {
	if (ctx?.request === undefined) {
		throw new TypeError(
			'socialResolvers(): the GraphQL context has no request — build the context from an HTTP request (Yoga does)',
		);
	}
	return ctx.request;
}

/** The query of the provider's callback URL, absolute or relative; nothing of it is echoed back. */
function callbackOf(callbackUrl: string): URLSearchParams {
	try {
		return new URL(callbackUrl, 'http://callback.invalid').searchParams;
	} catch {
		throw new GraphQLError('callbackUrl must be a URL', {
			extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
		});
	}
}

/**
 * The resolvers of the social SDL. A refusal of the core — `FLOW_EXPIRED`,
 * `PROVIDER_ERROR` (502), `SOCIAL_ACCOUNT_TAKEN`… — is rethrown as its
 * `GraphQLError`, so `janusMaskError()` answers its code and status; a
 * refusal after the flow was authenticated also carries `returnTo` and
 * `flowSpent` in its `extensions`. Needs `useJanus()` for the directives and
 * to set the session cookie of a completed sign-in.
 *
 * ```ts
 * const resolvers = mergeResolvers([socialResolvers({ auth }), mine]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function socialResolvers(
	options: SocialResolversOptions,
): SocialResolvers {
	const { auth, type } = options;
	const only = type === undefined ? {} : { type };
	const session = async (ctx: Context) => {
		const current = await auth
			.authenticate(requestOf(ctx), only)
			.then(undefined, rethrown);
		return current;
	};
	const userOf = (ctx: Context) =>
		requireUser<AnyUser>(
			ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
			type === undefined ? {} : { type },
		);
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			socialLinks: async (_, __, ctx) => {
				const user = await userOf(ctx);
				const links = await auth.social.list(user).then(undefined, rethrown);
				return links.map(linkOut);
			},
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			socialSignInStart: async (_, { provider, returnTo }) =>
				flowOut(
					await auth.social
						.start({
							provider,
							...(returnTo == null ? {} : { returnTo }),
							...only,
						})
						.then(undefined, rethrown),
				),
			socialSignInComplete: async (_, { callbackUrl, flow }, ctx) => {
				const request = requestOf(ctx);
				const callback = callbackOf(callbackUrl);
				const current = await session(ctx);
				const done = await auth.social
					.complete({ callback, flow, current })
					.then(undefined, rethrown);
				if (done.status === 'signedIn') {
					sendCookie(request, auth.cookie.serialize(done.token, done.session));
					return {
						status: 'signedIn',
						user: done.user,
						userId: done.user.id,
						expiresAt: done.session.expiresAt.toISOString(),
						created: done.created,
						linked: done.linked,
						newDevice: done.newDevice,
						returnTo: done.returnTo,
					};
				}
				if (done.status === 'secondFactor') {
					return {
						status: 'secondFactor',
						challenge: done.challenge,
						expiresAt: done.expiresAt.toISOString(),
						returnTo: done.returnTo,
					};
				}
				return {
					status: 'linked',
					link: linkOut(done.link),
					returnTo: done.returnTo,
				};
			},
			linkSocial: async (_, { provider, returnTo }, ctx) => {
				const current = await session(ctx);
				if (current === null) throw denial('UNAUTHENTICATED');
				return flowOut(
					await auth.social
						.link(current, {
							provider,
							...(returnTo == null ? {} : { returnTo }),
						})
						.then(undefined, rethrown),
				);
			},
			unlinkSocial: async (_, { provider, accountId }, ctx) => {
				const user = await userOf(ctx);
				return auth.social
					.unlink(user, { provider, accountId })
					.then(undefined, rethrown);
			},
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		SocialSignInResult: {
			__resolveType: (result) =>
				result.status === 'signedIn'
					? 'SocialSignedIn'
					: result.status === 'secondFactor'
						? 'SocialSecondFactor'
						: 'SocialLinked',
		},
	};
}
