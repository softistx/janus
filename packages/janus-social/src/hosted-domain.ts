/**
 * The hosted-domain rule of a connection: a Google Workspace connection can
 * require the verified ID token's `hd` claim to be one domain, so a personal
 * account never signs in through a tenant's connection.
 */

import type * as oauth from 'oauth4webapi';
import { providerError } from './failure';

/** The authorization-request hint. Only a UI hint: the visitor can edit it, so `requireHostedDomain` is what enforces. */
export function hostedDomainParams(
	domain: string | undefined,
): Readonly<Record<string, string>> {
	return domain === undefined ? {} : { hd: domain };
}

/**
 * Throws `PROVIDER_ERROR` (`refused`, cause `{ check: 'hd' }`) unless the
 * verified ID token's `hd` claim is a string equal to `domain`, compared in
 * lowercase. Read from the ID token's claims only, before userinfo is asked,
 * so userinfo can never supply it. Nothing of the claim is kept in the error.
 */
export function requireHostedDomain(
	claims: oauth.IDToken,
	domain: string | undefined,
): void {
	if (domain === undefined) return;
	const claimed = claims['hd'];
	if (typeof claimed !== 'string' || claimed.toLowerCase() !== domain) {
		throw providerError('the ID token', 'refused', { check: 'hd' });
	}
}
