/** `google`: Google through OpenID Connect. */

import type { SocialProvider } from '@softistx/janus';
import { checkCredentials, requireText } from './check-options';
import { identityOf, isTrue, text } from './claims';
import { discover } from './discovery';
import { providerError } from './failure';
import { createOidcProvider } from './oidc-engine';
import type { GoogleOptions } from './options';
import { transport } from './transport';

const ISSUER = 'https://accounts.google.com';

/**
 * Google sign-in. The e-mail counts when the ID token's `email_verified` is
 * true. With `hostedDomain`, the sign-in is also refused unless the ID
 * token's `hd` claim is that domain — Google's `hd` request parameter is a
 * hint the visitor can edit, so the claim is what is trusted.
 */
export function google(options: GoogleOptions): SocialProvider {
	const where = 'google';
	checkCredentials(where, options);
	const domain = options.hostedDomain;
	if (domain !== undefined) requireText(where, 'hostedDomain', domain);
	return createOidcProvider({
		credentials: options,
		// Neither honours `acr_values` (Google ignores it, Entra answers its own `acrs`).
		perRequestStepUp: false,
		scopes: ['openid', 'email', 'profile'],
		server: discover(ISSUER, transport(options.fetch, options.timeout)),
		...(domain === undefined ? {} : { authorizationParams: { hd: domain } }),
		identity: (claims) => {
			if (domain !== undefined && text(claims, 'hd') !== domain) {
				throw providerError('the ID token', 'refused');
			}
			return identityOf(
				claims,
				isTrue(claims, 'email_verified'),
				'the ID token',
			);
		},
	});
}
