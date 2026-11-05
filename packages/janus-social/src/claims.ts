/** Reading an ID token's claims into the core's `SocialIdentity`. */

import type { SocialIdentity } from '@softistx/janus';
import type { IDToken } from 'oauth4webapi';
import { providerError } from './failure';

/** A claim that is a non-empty string, or `undefined`. */
export function text(claims: IDToken, name: string): string | undefined {
	const value = claims[name];
	return typeof value === 'string' && value !== '' ? value : undefined;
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
	};
}
