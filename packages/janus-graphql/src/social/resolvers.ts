/**
 * The resolvers of the social SDL: `Query.socialLinks`, the four
 * `Mutation` fields and the result union's `__resolveType`. The flow is the
 * caller's to keep (the BFF's own cookie): nothing here sets a flow cookie.
 * A completed sign-in sets the session cookie through `useJanus()`'s
 * `onResponse`, as a renewed one is.
 */

import { denial, rethrown } from '../errors';
import { requireUser } from '../helpers';
import { sendCookie } from '../renewal';
import { callbackOf, flowOut, linkOut, requestOf } from './shape';
import type {
	AnyUser,
	Context,
	SocialResolvers,
	SocialResolversOptions,
} from './types';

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
		return auth.authenticate(requestOf(ctx), only).then(undefined, rethrown);
	};
	// `ctx.janus` is what `useJanus()` puts on every context.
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
