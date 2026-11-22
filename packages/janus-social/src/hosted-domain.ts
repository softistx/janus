/**
 * The hosted-domain rule of a connection: a Google Workspace connection can
 * require the verified ID token's `hd` claim to be one domain, so a personal
 * account never signs in through a tenant's connection.
 */

import type * as oauth from 'oauth4webapi';
import { normalizeDomain } from './connections/domain';
import { providerError } from './failure';

/**
 * The lowercase ASCII (punycode) form of a `hostedDomain`, or `undefined` when
 * unset. Pushes `"hostedDomain" must be a domain` onto `problems` when it is
 * set and is not a domain.
 */
export function checkHostedDomain(
	problems: string[],
	where: string,
	value: unknown,
): string | undefined {
	if (value === undefined) return undefined;
	const domain = normalizeDomain(value);
	if (domain === null)
		problems.push(`${where}: "hostedDomain" must be a domain`);
	return domain ?? undefined;
}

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
	// Printable ASCII only: a full-Unicode lowercase would fold U+212A (Kelvin) into `k`.
	if (
		typeof claimed !== 'string' ||
		!/^[\x21-\x7e]+$/.test(claimed) ||
		claimed.toLowerCase() !== domain
	) {
		throw providerError('the ID token', 'refused', { check: 'hd' });
	}
}
