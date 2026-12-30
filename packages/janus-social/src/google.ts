/** `google`: Google through OpenID Connect. */

import type { SocialProvider } from '@softistx/janus';
import { checkCredentials, requireText } from './check-options';
import { identityOf, isTrue } from './claims';
import { discover } from './discovery';
import { checkHostedDomain } from './hosted-domain';
import { createOidcProvider } from './oidc-engine';
import type { GoogleOptions, SecretSource } from './options';
import { withFileSecret } from './secret-file';
import { transport } from './transport';

/** The option as the engine compares it (lowercase ASCII); a `TypeError` when it is not a domain. */
function hostedDomainOf(where: string, value: unknown): string | undefined {
	if (value === undefined) return undefined;
	requireText(where, 'hostedDomain', value);
	const problems: string[] = [];
	const domain = checkHostedDomain(problems, where, value);
	if (problems.length > 0) throw new TypeError(problems.join('\n'));
	return domain;
}

const ISSUER = 'https://accounts.google.com';

/**
 * Google sign-in. The e-mail counts when the ID token's `email_verified` is
 * true. With `hostedDomain` (normalised, so `Acme.com` works), the engine's
 * hosted-domain check also refuses the sign-in unless the ID token's `hd`
 * claim is that domain — Google's `hd` request parameter is a hint the
 * visitor can edit, so the claim is what is trusted.
 */
export function google(options: SecretSource<GoogleOptions>): SocialProvider {
	const where = 'google';
	const settings = withFileSecret<GoogleOptions>(where, options);
	checkCredentials(where, settings);
	const domain = hostedDomainOf(where, settings.hostedDomain);
	return createOidcProvider({
		credentials: settings,
		// Neither honours `acr_values` (Google ignores it, Entra answers its own `acrs`).
		perRequestStepUp: false,
		scopes: ['openid', 'email', 'profile'],
		server: discover(ISSUER, transport(settings.fetch, settings.timeout)),
		...(domain === undefined ? {} : { hostedDomain: domain }),
		identity: (claims) =>
			identityOf(claims, isTrue(claims, 'email_verified'), 'the ID token'),
	});
}
