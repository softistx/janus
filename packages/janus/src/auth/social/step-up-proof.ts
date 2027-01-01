/**
 * Whether an identity proves the step-up its flow asked for. **The core
 * decides, on its own clock**: a provider that ignored `acr_values` or
 * `max_age` is caught here, and evidence that is missing is a refusal
 * (fail closed), since `acr_values` is only a request to the provider.
 *
 * Deliberately duplicated by `@softistx/janus-social`'s `holdsStepUp` (a
 * package that must not import this one's internals): docs/agents/duplication.md, "Deliberate
 * duplications".
 */

import type { SocialIdentity, SocialStepUpRequest } from '../config';
import type { SocialStepUpProof } from '../types';

/** Clock skew allowed between this server and the provider, in both directions. */
export const AUTH_TIME_TOLERANCE_MS = 60_000;

/** Why a request is not proven: the part that failed, for logs only. */
export type StepUpFailure = 'acr' | 'authTime';

/**
 * The proof the identity gives of `request`, or the part that failed.
 *
 * - `acrValues`: the identity's `acr` must be one of them;
 * - `maxAge`: the identity's `authTime` must lie within
 *   `[now - maxAge - 60 s, now + 60 s]`, so `maxAge: 0` asks for roughly the
 *   last minute.
 */
export function proveStepUp(
	request: SocialStepUpRequest,
	identity: Pick<SocialIdentity, 'acr' | 'authTime'>,
	now: Date,
): SocialStepUpProof | StepUpFailure {
	const { acr, authTime } = identity;
	if (
		request.acrValues !== null &&
		(acr === undefined || !request.acrValues.includes(acr))
	) {
		return 'acr';
	}
	if (request.maxAge !== null) {
		if (authTime === undefined) return 'authTime';
		const at = authTime.getTime();
		const earliest =
			now.getTime() - request.maxAge * 1000 - AUTH_TIME_TOLERANCE_MS;
		if (at < earliest || at > now.getTime() + AUTH_TIME_TOLERANCE_MS) {
			return 'authTime';
		}
	}
	return {
		acrValues: request.acrValues,
		maxAge: request.maxAge,
		acr: acr ?? null,
		authTime: authTime ?? null,
	};
}
