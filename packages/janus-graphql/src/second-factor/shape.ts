/**
 * The answers of the second-factor resolvers: a core result as the plain
 * object the schema's fields read, timestamps as ISO-8601 strings.
 */

import type { ChallengeIn, ChallengeOut, Context } from './types';

/** The request: the session and device cookies are HTTP, so a context with none is a wiring mistake. */
export function requestOf(ctx: Context | undefined): Request {
	if (ctx?.request === undefined) {
		throw new TypeError(
			'secondFactorResolvers(): the GraphQL context has no request — build the context from an HTTP request (Yoga does)',
		);
	}
	return ctx.request;
}

/**
 * The sign-in challenge as `JanusSecondFactorChallenge`, for your own
 * sign-in resolver: pass it the core's `status: 'secondFactor'` answer.
 *
 * ```ts
 * if (result.status === 'secondFactor') return { __typename: 'JanusSecondFactorChallenge', ...secondFactorChallengeOut(result) };
 * ```
 */
export function secondFactorChallengeOut(result: ChallengeIn): ChallengeOut {
	return {
		challenge: result.challenge,
		expiresAt: result.expiresAt.toISOString(),
		methods: result.methods,
		passkeyOptions:
			result.passkeyOptions === undefined
				? null
				: JSON.stringify(result.passkeyOptions),
	};
}
