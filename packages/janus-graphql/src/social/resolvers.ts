/**
 * The resolvers of the social SDL: `Query.socialLinks`, the four
 * `Mutation` fields and the result union's `__resolveType`. The flow is the
 * caller's to keep (the BFF's own cookie): nothing here sets a flow cookie.
 * A completed sign-in sets the session cookie through `useJanus()`'s
 * `onResponse`, as a renewed one is.
 */

import { denial, rethrown } from '../errors';
import { requireUser } from '../helpers';
import { sendNoStore } from '../renewal';
import { requestOf } from '../surface/request';
import { signedInAnswer } from '../surface/signed-in';
import { callbackOf, flowOut, linkOut } from './shape';
import type {
	AnyUser,
	CompletedOut,
	Context,
	SocialAuth,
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
	const { auth, type, answerToken = false } = options;
	const only = type === undefined ? {} : { type };
	const deps: Deps = {
		auth,
		answerToken,
		only,
		session: (ctx) =>
			auth
				.authenticate(requestOf(ctx, 'socialResolvers'), only)
				.then(undefined, rethrown),
		// `ctx.janus` is what `useJanus()` puts on every context.
		userOf: (ctx) =>
			requireUser<AnyUser>(
				ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
				type === undefined ? {} : { type },
			),
	};
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: { socialLinks: socialLinks(deps) },
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			socialSignInStart: socialSignInStart(deps),
			socialSignInComplete: socialSignInComplete(deps),
			linkSocial: linkSocial(deps),
			unlinkSocial: unlinkSocial(deps),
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

/** What every field's resolver reads, resolved once by `socialResolvers()`. */
interface Deps {
	readonly auth: SocialAuth;
	/** Answer the session token instead of setting the cookie. */
	readonly answerToken: boolean;
	/** `{ type }` when the application named one, else nothing. */
	readonly only: { readonly type?: string };
	session(ctx: Context): ReturnType<SocialAuth['authenticate']>;
	userOf(ctx: Context): Promise<AnyUser>;
}

type Mutations = SocialResolvers['Mutation'];

/** `Query.socialLinks`: the signed-in user's links. */
function socialLinks({
	auth,
	userOf,
}: Deps): SocialResolvers['Query']['socialLinks'] {
	return async (_, __, ctx) => {
		const user = await userOf(ctx);
		const links = await auth.social.list(user).then(undefined, rethrown);
		return links.map(linkOut);
	};
}

/** `Mutation.socialSignInStart`: where to send the visitor, and the flow to keep. */
function socialSignInStart({
	auth,
	only,
}: Deps): Mutations['socialSignInStart'] {
	return async (_, { provider, returnTo }, ctx) => {
		const request = requestOf(ctx, 'socialResolvers');
		const start = await auth.social
			.start({
				provider,
				...(returnTo == null ? {} : { returnTo }),
				...only,
			})
			.then(undefined, rethrown);
		// `flow` is a single-use secret: no cache keeps it.
		sendNoStore(request);
		return flowOut(start);
	};
}

/** `Mutation.socialSignInComplete`: completes the flow; a sign-in sets the session cookie, or answers its token with `answerToken`. */
function socialSignInComplete({
	auth,
	answerToken,
	session,
}: Deps): Mutations['socialSignInComplete'] {
	return async (_, { callbackUrl, flow }, ctx) => {
		const request = requestOf(ctx, 'socialResolvers');
		const callback = callbackOf(callbackUrl);
		const current = await session(ctx);
		const done = await auth.social
			.complete({ callback, flow, current })
			.then(undefined, rethrown);
		return completedOut(done, { auth, answerToken }, request);
	};
}

/** `Mutation.linkSocial`: starts linking an account to the signed-in user. */
function linkSocial({ auth, session }: Deps): Mutations['linkSocial'] {
	return async (_, { provider, returnTo }, ctx) => {
		const request = requestOf(ctx, 'socialResolvers');
		const current = await session(ctx);
		if (current === null) throw denial('UNAUTHENTICATED');
		const start = await auth.social
			.link(current, {
				provider,
				...(returnTo == null ? {} : { returnTo }),
			})
			.then(undefined, rethrown);
		sendNoStore(request);
		return flowOut(start);
	};
}

/** `Mutation.unlinkSocial`: removes one of the signed-in user's links. */
function unlinkSocial({ auth, userOf }: Deps): Mutations['unlinkSocial'] {
	return async (_, { provider, accountId }, ctx) => {
		const user = await userOf(ctx);
		return auth.social
			.unlink(user, { provider, accountId })
			.then(undefined, rethrown);
	};
}

/** What the core's answer becomes in the schema's union. */
function completedOut(
	done: Awaited<ReturnType<SocialAuth['social']['complete']>>,
	{ auth, answerToken }: Pick<Deps, 'auth' | 'answerToken'>,
	request: Request,
): CompletedOut {
	if (done.status === 'signedIn') {
		return {
			status: 'signedIn',
			// No device cookie: social tracks no device.
			...signedInAnswer(
				{ auth, answerToken, device: undefined },
				request,
				done,
			),
			created: done.created,
			linked: done.linked,
			returnTo: done.returnTo,
		};
	}
	if (done.status === 'secondFactor') {
		// The challenge is single-use: no cache keeps it.
		sendNoStore(request);
		return {
			status: 'secondFactor',
			challenge: done.challenge,
			expiresAt: done.expiresAt.toISOString(),
			methods: done.methods,
			passkeyOptions:
				done.passkeyOptions === undefined
					? null
					: JSON.stringify(done.passkeyOptions),
			returnTo: done.returnTo,
		};
	}
	return {
		status: 'linked',
		link: linkOut(done.link),
		returnTo: done.returnTo,
	};
}
