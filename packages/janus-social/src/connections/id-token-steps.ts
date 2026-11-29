/** The steps a connection hands to the code exchange, built from its {@link IdTokenPolicy}. */

import type { IdTokenSteps } from '../code-exchange';
import {
	algorithmsOf,
	CLOCK_TOLERANCE,
	checkAlgorithm,
	checkAtHash,
	checkClaims,
	headerAlgorithm,
	type IdTokenPolicy,
	requireStepUp,
} from './id-token';

/**
 * The exchange's extra steps for a connection. `verifyKeys` is the connection
 * server's `verifySignature`. Throws a `TypeError` at wiring when the
 * pinned algorithm is not an accepted one.
 *
 * Order, in the exchange: oauth4webapi's checks (which read the claims, but
 * answer nothing), the `alg` against the accepted list, the signature, then
 * our claim checks: no claim is trusted, or handed on, before the signature
 * holds.
 */
export function idTokenSteps(
	policy: IdTokenPolicy,
	verifyKeys: (answer: Response) => Promise<void>,
): IdTokenSteps {
	const algorithms = algorithmsOf(policy.algorithm, policy.algorithms);
	const now = policy.now ?? Date.now;
	/** The `alg` the signature step already read, by token response, so the header is parsed once. */
	const read = new WeakMap<object, string>();
	return {
		clientExtras: {
			clockTolerance: CLOCK_TOLERANCE,
			...(policy.algorithm === undefined
				? {}
				: { idTokenSignedResponseAlg: policy.algorithm }),
		},
		async verifySignature(answer, tokens) {
			read.set(tokens, checkAlgorithm(tokens.id_token, algorithms));
			await verifyKeys(answer);
		},
		async checkIdToken(tokens, claims) {
			const nowMs = now();
			checkClaims(claims, policy, Math.floor(nowMs / 1000));
			await checkAtHash(
				claims,
				read.get(tokens) ?? headerAlgorithm(tokens.id_token),
				tokens.access_token,
			);
			requireStepUp(claims, policy.stepUp, nowMs);
		},
	};
}
