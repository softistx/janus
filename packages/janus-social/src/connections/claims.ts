/** A connection's validated ID token claims, read into the core's `SocialIdentity` under its e-mail trust policy. */

import type { SocialIdentity } from '@softistx/janus';
import type { IDToken } from 'oauth4webapi';
import { isTrue, personOf, text } from '../claims';
import { providerError } from '../failure';
import type { UserinfoNames } from '../userinfo';
import { domainOfEmail } from './domain';
import type { OidcConnection } from './types';

/** What the mapping reads of a connection record. */
export type ClaimPolicy = Pick<
	OidcConnection,
	'domains' | 'emailTrust' | 'claims'
>;

/** The ID token claim names the identity reads: the ones userinfo may fill. */
export function claimNames(names: OidcConnection['claims']): UserinfoNames {
	return {
		email: names?.email ?? 'email',
		emailVerified: names?.emailVerified ?? 'email_verified',
		name: names?.name ?? 'name',
		picture: names?.picture ?? 'picture',
	};
}

/** The canonical address (local part as sent, ASCII lowercase domain) of a well-formed one, or `null`. */
function canonical(address: string): { email: string; domain: string } | null {
	const domain = domainOfEmail(address);
	return domain === null
		? null
		: {
				email: `${address.slice(0, address.indexOf('@'))}@${domain}`,
				domain,
			};
}

/** Whether `domain` is one of the connection's own: an exact match, no subdomain. */
function listed(domains: readonly string[], domain: string): boolean {
	return domains.includes(domain);
}

/**
 * The identity the connection's identity provider vouches for. `sub` is the
 * account, always. `emailVerified` is true only when the connection's
 * `emailTrust` holds (`'claimAndDomain'` by default): a verified claim from a
 * domain the connection does not own never reaches the core as verified, so
 * the core refuses to link a local account by it. A malformed address is
 * `email: null`, never verified. A claim that is not a string is ignored.
 */
export function connectionIdentity(
	connection: ClaimPolicy,
	claims: IDToken,
	step: string,
): SocialIdentity {
	const accountId = text(claims, 'sub');
	if (accountId === undefined) {
		throw providerError(step, 'refused');
	}
	const names = connection.claims ?? {};
	const address = text(claims, names.email ?? 'email');
	const parsed = address === undefined ? null : canonical(address);
	const email = parsed === null ? null : parsed.email;
	const domain = parsed === null ? null : parsed.domain;
	const claimed = isTrue(claims, names.emailVerified ?? 'email_verified');
	const owned = domain !== null && listed(connection.domains, domain);
	const trust = connection.emailTrust ?? 'claimAndDomain';
	const verified =
		email !== null &&
		(trust === 'claim'
			? claimed
			: trust === 'domain'
				? owned
				: claimed && owned);
	const name = text(claims, names.name ?? 'name');
	const picture = text(claims, names.picture ?? 'picture');
	return {
		accountId,
		email,
		emailVerified: verified,
		...(name === undefined ? {} : { name }),
		...(picture === undefined ? {} : { picture }),
		...personOf(claims),
	};
}
