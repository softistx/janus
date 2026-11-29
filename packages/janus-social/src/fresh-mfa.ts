/** How recent a provider's second factor must be for the core to rely on it. */

import type { SocialIdentity, SocialProvider } from '@softistx/janus';

/** Seconds of clock skew allowed on a future `auth_time`. */
const SKEW = 60;

/**
 * `provider` whose identity keeps its `acr` and `amr` only when the visitor
 * authenticated within `maxAge` seconds: an `auth_time` that is absent, older
 * than that or more than 60 s in the future drops both, so no `mfa` is
 * recorded and the core asks its own second factor. The sign-in itself is
 * never refused for it.
 */
export function withFreshMfa(
	provider: SocialProvider,
	maxAge: number,
	now: () => number = Date.now,
): SocialProvider {
	return {
		...provider,
		async exchange(flow) {
			const identity = await provider.exchange(flow);
			const { authTime } = identity;
			const age =
				authTime === undefined
					? Number.NaN
					: (now() - authTime.getTime()) / 1000;
			if (age >= -SKEW && age <= maxAge) return identity;
			const { acr: _acr, amr: _amr, ...rest } = identity;
			return rest satisfies SocialIdentity;
		},
	};
}
