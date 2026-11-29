/**
 * Finding the provider a flow names: the static `providers` first, then the
 * application's `resolveProvider`. Nothing is caught here — a resolver that
 * throws (a `StoreFailure` when its database is down) reaches the caller as
 * it is.
 */

import type { ResolvedSocial, SocialProvider } from '../config';
import { isSocialProvider, PROVIDER_NAME } from '../config/resolve-social';
import { checkFederatedAmr, checkSatisfies } from './federated-amr';

/**
 * The provider called `name`, or `null` when the type configures none:
 *
 * - a name in `providers` wins, and the resolver is not asked;
 * - a name that any user type configures in `providers` is never the
 *   resolver's: links are keyed by (provider, accountId) across the whole
 *   instance, so a resolver answering it for another type would let a
 *   tenant's provider squat on the static one's accounts. It is `null`,
 *   without a call (`staticNames` holds them all);
 * - a name that does not fit the provider-name pattern never reaches the
 *   resolver, so what it receives is always a name `social.start` could take;
 * - the resolver's `null` is `null`; anything else it answers must be a
 *   provider, or this is a `TypeError` (the application's bug, not a refusal).
 */
export async function findProvider(
	social: ResolvedSocial | null,
	name: string,
	staticNames: ReadonlySet<string>,
): Promise<SocialProvider | null> {
	if (social === null) return null;
	const configured = social.providers.get(name);
	if (configured !== undefined) return configured;
	if (
		social.resolveProvider === null ||
		!PROVIDER_NAME.test(name) ||
		staticNames.has(name)
	) {
		return null;
	}

	const resolved = await social.resolveProvider(name);
	if (resolved === null) return null;
	if (!isSocialProvider(resolved)) {
		throw new TypeError(
			`social.resolveProvider("${name}") must answer a provider — an object with authorizationUrl and exchange — or null`,
		);
	}
	checkFederatedAmr(resolved.federatedAmr, `social.resolveProvider("${name}")`);
	checkSatisfies(
		resolved.satisfiesSecondFactor,
		`social.resolveProvider("${name}")`,
	);
	return resolved;
}
