/**
 * The answers of the second-factor resolvers: a core result as the plain
 * object the schema's fields read, timestamps as ISO-8601 strings.
 */

import { sendNoStore } from '../renewal';
import type { ChallengeIn, ChallengeOut } from './types';

/**
 * The sign-in challenge as `JanusSecondFactorChallenge`, for your own
 * sign-in resolver: pass it the core's `status: 'secondFactor'` answer and the
 * request (`ctx.request`). The challenge is single-use, so the response is sent
 * `Cache-Control: no-store` (through `useJanus()`'s `onResponse`, over HTTP);
 * without the request nothing is sent and the response is yours to mark.
 *
 * ```ts
 * if (result.status === 'secondFactor') return { __typename: 'JanusSecondFactorChallenge', ...secondFactorChallengeOut(result, ctx.request) };
 * ```
 */
export function secondFactorChallengeOut(
	result: ChallengeIn,
	request?: Request,
): ChallengeOut {
	if (request !== undefined) sendNoStore(request);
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
