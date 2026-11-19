/** `oidcProvider`: any OpenID Connect provider, by its issuer. */

import type { SocialProvider } from '@softistx/janus';
import {
	checkCredentials,
	checkScopes,
	checkSecurity,
	requireHttps,
} from './check-options';
import { identityOf, isTrue } from './claims';
import { discover } from './discovery';
import { createOidcProvider } from './oidc-engine';
import type { OidcProviderOptions } from './options';
import { transport } from './transport';

const DEFAULT_SCOPES = ['openid', 'email', 'profile'];

/**
 * An OpenID Connect provider, found through
 * `<issuer>/.well-known/openid-configuration` on first use. The authorization
 * code flow with PKCE; the ID token's `iss`, `aud`, `exp` and `nonce` are
 * checked, and `email_verified` decides whether its e-mail counts.
 */
export function oidcProvider(options: OidcProviderOptions): SocialProvider {
	const where = 'oidcProvider';
	requireHttps(where, 'issuer', options.issuer);
	checkCredentials(where, options);
	checkSecurity(where, options);
	const scopes = checkScopes(where, options.scopes ?? DEFAULT_SCOPES);
	return createOidcProvider({
		credentials: options,
		security: options,
		scopes: scopes.includes('openid') ? scopes : ['openid', ...scopes],
		perRequestStepUp: true,
		...(options.federatedAmr === undefined
			? {}
			: { federatedAmr: options.federatedAmr }),
		server: discover(options.issuer, transport(options.fetch, options.timeout)),
		identity: (claims) =>
			identityOf(claims, isTrue(claims, 'email_verified'), 'the ID token'),
	});
}
