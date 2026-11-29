/** `clavixProvider`: "Sign in with Clavix", the preset over `oidcStepUp`'s engine. */

import type { SocialProvider } from '@softistx/janus';
import * as oauth from 'oauth4webapi';
import { checkCredentials, checkScopes, requireHttps } from './check-options';
import { identityOf, isTrue } from './claims';
import { idTokenSteps } from './connections/id-token-steps';
import { discover } from './discovery';
import { inStep } from './failure';
import { withFreshMfa } from './fresh-mfa';
import { createOidcProvider, type EngineServer } from './oidc-engine';
import type { ClavixProviderOptions } from './options';
import { readSecretFile } from './secret-file';
import { transport } from './transport';

const DEFAULT_SCOPES = ['openid', 'email', 'profile'];

/** The algorithms Clavix signs ID tokens with: ES256 by default, EdDSA per tenant. */
const CLAVIX_ALGORITHMS = ['ES256', 'EdDSA'] as const;

/** How old (seconds) the visitor's authentication may be for `trustProviderMfa` to rely on it: 12 hours. */
const DEFAULT_MFA_MAX_AGE = 43_200;

/**
 * What Clavix's `acr` and `amr` earn the session when `trustProviderMfa` is
 * on: its `urn:clavix:acr:mfa` (two factors) and `phr` (a user-verified
 * passkey) and an `amr` of `mfa`. A lone `otp` is one factor and is not
 * mapped: Clavix reports an e-mailed code as `email`.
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
 * the server's nonce), the issuer on `https` and the secret read from a file
 * only its owner can access. The ID token's e-mail counts when
 * `email_verified` is true; the core's `EMAIL_UNVERIFIED` decides what an
 * unverified one may do.
 *
 * With `trustProviderMfa`, `max_age` (`mfaMaxAge`) is sent, the ID token's
 * signature is verified against the issuer's keys (its `alg` ES256 or
 * EdDSA, its `azp` and `iat` checked), and an `acr` or `amr`
 * that shows a second factor, with an `auth_time` within `mfaMaxAge`, records
 * `mfa` in the session's `amr` and sets `satisfiesSecondFactor`, so the core
 * signs a user with an active second factor in through an existing link
 * without its challenge. Off by default.
 */
export function clavixProvider(options: ClavixProviderOptions): SocialProvider {
	const where = 'clavixProvider';
	requireHttps(where, 'issuer', options.issuer);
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
	const { mfaMaxAge = DEFAULT_MFA_MAX_AGE } = options;
	if (!Number.isSafeInteger(mfaMaxAge) || mfaMaxAge <= 0) {
		throw new TypeError(`${where}: "mfaMaxAge" must be a positive integer`);
	}
	const scopes = checkScopes(where, options.scopes ?? DEFAULT_SCOPES);
	const http = transport(options.fetch, options.timeout);
	const discovered = discover(options.issuer, http);
	const trust = trustProviderMfa === true;
	const server: EngineServer = trust
		? {
				session: async () => {
					const as = await discovered();
					return {
						server: as,
						http,
						idToken: idTokenSteps(
							{
								issuer: as.issuer,
								clientId: options.clientId,
								algorithms: CLAVIX_ALGORITHMS,
							},
							(answer) =>
								inStep('the ID token signature', () =>
									oauth.validateApplicationLevelSignature(as, answer, http),
								),
						),
					};
				},
			}
		: { server: discovered };
	const provider = createOidcProvider({
		credentials: {
			clientId: options.clientId,
			clientSecret,
			redirectUri: options.redirectUri,
			...(options.fetch === undefined ? {} : { fetch: options.fetch }),
			...(options.timeout === undefined ? {} : { timeout: options.timeout }),
		},
		security: { pushedAuthorization: 'always', dpop: true },
		scopes: scopes.includes('openid') ? scopes : ['openid', ...scopes],
		...server,
		perRequestStepUp: true,
		...(trust
			? {
					federatedAmr: MFA,
					authorizationParams: { ['max_age']: String(mfaMaxAge) },
				}
			: {}),
		identity: (claims) =>
			identityOf(claims, isTrue(claims, 'email_verified'), 'the ID token'),
	});
	return trust
		? withFreshMfa({ ...provider, satisfiesSecondFactor: true }, mfaMaxAge)
		: provider;
}
