/**
 * A standing grant written over in place, only while it still holds what the
 * consent read: the state an undo writes back is then the one that was
 * replaced, never an older one.
 */

import type { OAuthBound, OAuthGrantRecord } from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import type { ServerContext } from './options';

/** How many times a consent reads the standing grant again before it stops writing conditionally. */
export const REPLACE_TRIES = 3;

/** Whether the store can write a grant conditionally: its `undo` capability. */
export const replaces = (ctx: ServerContext): boolean =>
	ctx.store.restoreGrant !== undefined;

/** What a consent sets on the standing grant it writes over. */
interface Consented {
	readonly scopes: readonly string[];
	readonly bound: OAuthBound | undefined;
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
}

/** The grant as written, `null` when `standing` no longer holds what was read. */
export async function replaceGrant(
	ctx: ServerContext,
	standing: OAuthGrantRecord,
	consented: Consented,
	now: Date,
): Promise<OAuthGrantRecord | null> {
	const { bound, authorizationDetails, ...kept } = standing;
	const next = {
		scopes: [...consented.scopes],
		updatedAt: now,
		...(consented.bound === undefined ? {} : { bound: consented.bound }),
		...(consented.authorizationDetails.length === 0
			? {}
			: {
					authorizationDetails: structuredClone([
						...consented.authorizationDetails,
					]),
				}),
	};
	const left = {
		id: standing.id,
		userId: standing.userId,
		scopes: standing.scopes,
		updatedAt: standing.updatedAt,
		...(bound === undefined ? {} : { bound }),
		...(authorizationDetails === undefined ? {} : { authorizationDetails }),
	};
	const written = await ctx.store.restoreGrant?.(left, next, now);
	// Not read back: a later consent would pass for this one.
	return written === true ? { ...kept, ...next } : null;
}
