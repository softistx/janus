/** `oidcStepUp`: an OpenID Connect tenant that enforces a step-up. */

import { SocialError, type SocialProvider } from '@softistx/janus';
import { checkCredentials, checkSecurity, requireHttps } from './check-options';
import { identityOf, isTrue } from './claims';
import { discover } from './discovery';
import { createOidcProvider } from './oidc-engine';
import type { OidcStepUpOptions } from './options';
import { checkStepUp, holdsStepUp } from './step-up';
import { transport } from './transport';

/**
 * Sign-in, by the tenant's issuer. The e-mail counts when the ID
 * token's `email_verified` is true. With `acrValues` and `maxAge`, the
 * authorization request asks for them and the sign-in is refused unless the
 * ID token's `acr` and `auth_time` prove them: the request parameters are
 * hints the visitor can edit, so the claims are what is trusted; an unproven
 * step-up is `SOCIAL_STEP_UP_UNMET`. "Now" is `Date.now()` at the exchange.
 * A flow's own `stepUp` request is held too, on top of these fixed values
 * (the `acr_values` both list, the smaller `max_age`).
 */
export function oidcStepUp(options: OidcStepUpOptions): SocialProvider {
	const where = 'oidcStepUp';
	requireHttps(where, 'issuer', options.issuer);
	checkCredentials(where, options);
	checkSecurity(where, options);
	const { acrValues, maxAge } = options;
	checkStepUp(where, acrValues, maxAge);
	return createOidcProvider({
		credentials: options,
		security: options,
		scopes: ['openid', 'email', 'profile'],
		server: discover(options.issuer, transport(options.fetch, options.timeout)),
		fixedStepUp: {
			...(acrValues === undefined ? {} : { acrValues }),
			...(maxAge === undefined ? {} : { maxAge }),
		},
		perRequestStepUp: true,
		...(options.federatedAmr === undefined
			? {}
			: { federatedAmr: options.federatedAmr }),
		identity: (claims) => {
			if (!holdsStepUp(claims, acrValues, maxAge, Date.now())) {
				throw new SocialError(
					'SOCIAL_STEP_UP_UNMET',
					'the ID token: the identity provider did not prove the step-up this provider requires',
				);
			}
			return identityOf(
				claims,
				isTrue(claims, 'email_verified'),
				'the ID token',
			);
		},
	});
}
