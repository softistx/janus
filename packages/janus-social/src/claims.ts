/** Reading an ID token's claims into the core's `SocialIdentity`. */

import type { SocialIdentity } from '@softistx/janus';
import type { IDToken } from 'oauth4webapi';
import { providerError } from './failure';

/** A claim that is a non-empty string, or `undefined`. */
export function text(claims: IDToken, name: string): string | undefined {
	const value = claims[name];
	return typeof value === 'string' && value !== '' ? value : undefined;
}

/** A claim that is a string with something besides blanks, trimmed, or `undefined`. */
export function trimmed(claims: IDToken, name: string): string | undefined {
	const value = claims[name];
	if (typeof value !== 'string') return undefined;
	const clean = value.trim();
	return clean === '' ? undefined : clean;
}

/** The optional `givenName`, `familyName` and `locale` the ID token carries (`given_name`, `family_name`, `locale`). */
export function personOf(
	claims: IDToken,
): Pick<SocialIdentity, 'givenName' | 'familyName' | 'locale'> {
	const givenName = trimmed(claims, 'given_name');
	const familyName = trimmed(claims, 'family_name');
	const locale = trimmed(claims, 'locale');
	return {
		...(givenName === undefined ? {} : { givenName }),
		...(familyName === undefined ? {} : { familyName }),
		...(locale === undefined ? {} : { locale }),
	};
}

/** Whether the provider says `true` — as a boolean, or as the string some providers send. */
export function isTrue(claims: IDToken, name: string): boolean {
	const value = claims[name];
	return value === true || value === 'true';
}

/**
 * The identity an OpenID Connect provider vouches for: `sub` is the account,
 * `email` counts only with `verified` true. **A missing `email` claim is
 * `email: null`, never a guess from another claim** (`preferred_username` is
 * the user's to edit).
 */
export function identityOf(
	claims: IDToken,
	verified: boolean,
	step: string,
): SocialIdentity {
	const accountId = text(claims, 'sub');
	if (accountId === undefined) {
		throw providerError(step, 'refused');
	}
	const email = text(claims, 'email') ?? null;
	const name = text(claims, 'name');
	const picture = text(claims, 'picture');
	return {
		accountId,
		email,
		emailVerified: email !== null && verified,
		...(name === undefined ? {} : { name }),
		...(picture === undefined ? {} : { picture }),
		...personOf(claims),
	};
}
