/** The steps a connection hands to the code exchange, built from its {@link IdTokenPolicy}. */

import type { ExchangeSetup } from '../code-exchange';
import {
	algorithmsOf,
	checkAlgorithm,
	checkAtHash,
	checkClaims,
	headerAlgorithm,
	type IdTokenPolicy,
	requireStepUp,
	toleranceOf,
} from './id-token';

type Steps = Pick<
	ExchangeSetup,
	'clientExtras' | 'verifySignature' | 'checkIdToken'
>;

/**
 * The exchange's extra steps for a connection. `verifyKeys` is the connection
 * server's `verifySignature`. Throws a `TypeError` at wiring when the
 * tolerance is not a whole number of seconds from 0 to 300.
 *
 * Order, in the exchange: oauth4webapi's checks, the `alg` against the pinned
 * list, the signature, then our claim checks — no claim is read before the
 * signature holds.
 */
export function idTokenSteps(
	policy: IdTokenPolicy,
	verifyKeys: (answer: Response) => Promise<void>,
): Steps {
	const tolerance = toleranceOf(policy.clockTolerance);
	const algorithms = algorithmsOf(policy.algorithm);
	const now = policy.now ?? Date.now;
	return {
		clientExtras: {
			clockTolerance: tolerance,
			...(policy.algorithm === undefined
				? {}
				: { idTokenSignedResponseAlg: policy.algorithm }),
		},
		async verifySignature(answer, tokens) {
			checkAlgorithm(tokens.id_token, algorithms);
			await verifyKeys(answer);
		},
		async checkIdToken(tokens, claims) {
			const nowMs = now();
			checkClaims(claims, policy, tolerance, Math.floor(nowMs / 1000));
			await checkAtHash(
				claims,
				headerAlgorithm(tokens.id_token),
				tokens.access_token,
			);
			requireStepUp(claims, policy.stepUp, nowMs);
		},
	};
}
