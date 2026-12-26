/** The one check of every grant read that uses or widens access. */

import { StoreFailure } from '@softistx/janus';
import type { OAuthGrantSummary } from '../store/types';

/**
 * The grant a store answered, refused as a `StoreFailure` when it stands and
 * is marked `detailsUnreadable`: its `authorizationDetails` are not what it
 * holds. Such a read never asks for the mark, so this is for a store that
 * sets it anyway. A revoked grant may carry it: nothing is used from one.
 */
export function usableGrant<G extends OAuthGrantSummary>(
	grant: G | null,
	operation: 'findGrant' | 'findUserGrant',
): G | null {
	if (grant?.detailsUnreadable === true && grant.revokedAt === null) {
		throw new StoreFailure(
			`${operation}: the grant's authorization details cannot be read, so nothing is used from it`,
			{ operation },
		);
	}
	return grant;
}
