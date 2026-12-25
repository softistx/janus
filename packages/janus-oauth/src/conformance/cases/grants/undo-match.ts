import type {
	OAuthGrantMatch,
	OAuthGrantRecord,
	OAuthGrantState,
} from '../../../store/types';
import { at } from '../../fixtures';

export const group = 'grants';

/** A poll of the device cases' own client. */
export const POLL = { clientId: 'client-1', resource: null };

/** What a `restoreGrant` call must find: the grant as it stands. */
export function matchOf(grant: OAuthGrantRecord): OAuthGrantMatch {
	const { id, userId, scopes, updatedAt, bound, authorizationDetails } = grant;
	return {
		id,
		userId,
		scopes,
		updatedAt,
		...(bound === undefined ? {} : { bound }),
		...(authorizationDetails === undefined ? {} : { authorizationDetails }),
	};
}

/** The consent the restore cases put back. */
export const EARLIER: OAuthGrantState = {
	scopes: ['read'],
	updatedAt: at(-60_000),
};
