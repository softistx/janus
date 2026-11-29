/** `clavixProvider`: "Sign in with Clavix", the preset over `oidcStepUp`'s engine. */

import type { SocialProvider } from '@softistx/janus';
import {
	checkCredentials,
	checkScopes,
	requireHttps,
	requireText,
} from './check-options';
import { identityOf, isTrue, text } from './claims';
import { discover } from './discovery';
import { providerError } from './failure';
import { createOidcProvider } from './oidc-engine';
import type { ClavixProviderOptions } from './options';
import { readSecretFile } from './secret-file';
import { transport } from './transport';

const DEFAULT_SCOPES = ['openid', 'email', 'profile'];

/**
 * What Clavix's `acr` and `amr` earn the session when `trustProviderMfa` is
 * on: its `urn:clavix:acr:mfa` (two factors) and `phr` (a user-verified
 * passkey) and an `amr` of `mfa`. A lone `otp` is not mapped: Clavix also
 * reports it for an e-mailed first-factor code.
 */
const MFA = {
	acr: {
		'urn:clavix:acr:mfa': ['mfa'],
		phr: ['mfa', 'hwk', 'user'],
	},
	amr: { mfa: ['mfa'] },
} as const;

/**
 * Sign-in with Clavix, as a few options. It is `oidcStepUp`'s engine with
 * what Clavix asks of a client fixed: pushed authorization requests always,
 * DPoP on the token request (a fresh ES256 key per exchange, one retry on
 * the server's nonce), the issuer on `https`, the secret read from a file only
 * its owner can access, and a sign-in refused when the ID token's e-mail is
 * not verified (an e-mail the provider does not vouch for never reaches the
 * core's linking).
 *
 * With `trustProviderMfa`, an ID token whose `acr` or `amr` shows a second
 * factor records `mfa` in the session's `amr`, so an application can skip its
 * own second-factor step (`isMultiFactor(session)`). Off by default.
 */
export function clavixProvider(options: ClavixProviderOptions): SocialProvider {
	const where = 'clavixProvider';
	requireHttps(where, 'issuer', options.issuer);
	requireText(where, 'clientId', options.clientId);
	const clientSecret = readSecretFile(
		where,
		'clientSecretFile',
		options.clientSecretFile,
	);
	checkCredentials(where, { ...options, clientSecret });
	const { trustProviderMfa } = options;
	if (trustProviderMfa !== undefined && typeof trustProviderMfa !== 'boolean') {
		throw new TypeError(`${where}: "trustProviderMfa" must be a boolean`);
	}
	const scopes = checkScopes(where, options.scopes ?? DEFAULT_SCOPES);
	return createOidcProvider({
		credentials: {
			clientId: options.clientId,
			clientSecret,
			redirectUri: options.redirectUri,
			...(options.fetch === undefined ? {} : { fetch: options.fetch }),
			...(options.timeout === undefined ? {} : { timeout: options.timeout }),
		},
		security: { pushedAuthorization: 'always', dpop: true },
		scopes: scopes.includes('openid') ? scopes : ['openid', ...scopes],
		server: discover(options.issuer, transport(options.fetch, options.timeout)),
		perRequestStepUp: true,
		...(trustProviderMfa === true ? { federatedAmr: MFA } : {}),
		identity: (claims) => {
			if (
				text(claims, 'email') !== undefined &&
				!isTrue(claims, 'email_verified')
			) {
				throw providerError('the ID token', 'refused');
			}
			return identityOf(claims, true, 'the ID token');
		},
	});
}
