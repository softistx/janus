/** `microsoft`: the Microsoft identity platform through OpenID Connect. */

import type { SocialProvider } from '@softistx/janus';
import { checkCredentials, requireText } from './check-options';
import { identityOf } from './claims';
import { inStep } from './failure';
import {
	isTenant,
	resolveTenant,
	serverForTokens,
	serverOf,
} from './microsoft-tenant';
import { createOidcProvider } from './oidc-engine';
import type { MicrosoftOptions } from './options';
import { fetcher } from './transport';

/**
 * Microsoft sign-in (work, school and personal accounts, by `tenant`).
 *
 * **The e-mail counts only when the ID token's optional `xms_edov` claim is
 * `true`** — Microsoft does not vouch for an address otherwise, and the
 * `email` claim of a work account can be set by a tenant admin to anything.
 * Add `xms_edov` to the app registration's optional ID-token claims, or every
 * Microsoft sign-in is an unverified e-mail (see the Microsoft guide). The
 * account is the token's `sub`, which is Microsoft's pairwise id for this app
 * registration.
 */
export function microsoft(options: MicrosoftOptions): SocialProvider {
	const where = 'microsoft';
	checkCredentials(where, options);
	const tenant = options.tenant ?? 'common';
	requireText(where, 'tenant', tenant);
	if (!isTenant(tenant)) {
		throw new TypeError(
			`${where}: "tenant" must be common, organizations, consumers, a tenant id or a domain`,
		);
	}
	const server = serverOf(tenant);
	const pinned = resolveTenant(tenant, (url, init) =>
		inStep('the tenant lookup', () =>
			fetcher(options.fetch, options.timeout)(url, init),
		),
	);
	return createOidcProvider({
		credentials: options,
		// Neither honours `acr_values` (Google ignores it, Entra answers its own `acrs`).
		perRequestStepUp: false,
		scopes: ['openid', 'email', 'profile'],
		server: async () => server,
		serverForTokens: (fixed, answer) =>
			serverForTokens(tenant, pinned, fixed, answer),
		identity: (claims) =>
			identityOf(claims, claims['xms_edov'] === true, 'the ID token'),
	});
}
