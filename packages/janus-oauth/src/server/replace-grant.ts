/**
 * A standing grant written over in place, or closed, only while it still holds
 * what the consent read: the state an undo writes back is then the one that was
 * replaced, never an older one, and nothing taken away meanwhile is inherited.
 */

import type {
	OAuthBound,
	OAuthGrantMatch,
	OAuthGrantRecord,
} from '../store/types';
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

/** `standing` as it was read: what a conditional write requires. */
function asRead(standing: OAuthGrantRecord): OAuthGrantMatch {
	const { id, userId, scopes, updatedAt, bound, authorizationDetails } =
		standing;
	return {
		id,
		userId,
		scopes,
		updatedAt,
		...(bound === undefined ? {} : { bound }),
		...(authorizationDetails === undefined ? {} : { authorizationDetails }),
	};
}

/**
 * Marks a standing grant revoked before it is swept, only while it holds what
 * was read; the sweep is the caller's. `false` when another write came first.
 * `true` with nothing to guard: a grant revoked already, or a store that cannot
 * write conditionally.
 */
export async function closeAsRead(
	ctx: ServerContext,
	standing: OAuthGrantRecord,
	now: Date,
): Promise<boolean> {
	if (!replaces(ctx) || standing.revokedAt !== null) return true;
	return (await ctx.store.restoreGrant?.(asRead(standing), null, now)) === true;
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
	const written = await ctx.store.restoreGrant?.(asRead(standing), next, now);
	// Not read back: a later consent would pass for this one.
	return written === true ? { ...kept, ...next } : null;
}
