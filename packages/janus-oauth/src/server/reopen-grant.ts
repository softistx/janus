/** The grant a consent opens: re-opening the user's standing one, after closing what a narrower consent must not leave alive. */

import { mintId } from '@softistx/janus';
import type { OAuthBound, OAuthGrantRecord } from '../store/types';
import { sameBound } from './bound';
import type { ServerContext } from './options';

/** What a consent is for: the client and the resource of the request. */
interface Taken {
	readonly clientId: string;
	readonly resource: string;
}

/** Whether `existing` must be swept first: the new consent allows fewer scopes, or binds another object. */
export function narrowsGrant(
	existing: OAuthGrantRecord | null,
	scopes: readonly string[],
	bound: OAuthBound | undefined,
): existing is OAuthGrantRecord {
	return (
		existing !== null &&
		(existing.scopes.some((s) => !scopes.includes(s)) ||
			!sameBound(existing.bound, bound))
	);
}

/**
 * Stores the grant a consent opens. The user's standing grant, when there is
 * one, keeps its own id and `createdAt` (the store's upsert), so `id` is only
 * the id a new grant gets.
 */
export function openGrant(
	ctx: ServerContext,
	userId: string,
	taken: Taken,
	scopes: readonly string[],
	bound: OAuthBound | undefined,
	now: Date,
	id: string = mintId(),
) {
	return ctx.store.upsertGrant({
		id,
		userId,
		clientId: taken.clientId,
		resource: taken.resource,
		scopes: [...scopes],
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
		...(bound === undefined ? {} : { bound }),
	});
}

/**
 * A narrower consent, or one bound to another object, must not leave the
 * earlier tokens alive: sweep them, then re-open the grant.
 */
export async function reopenGrant(
	ctx: ServerContext,
	userId: string,
	taken: Taken,
	scopes: readonly string[],
	bound: OAuthBound | undefined,
	now: Date,
) {
	const existing = await ctx.store.findUserGrant(
		userId,
		taken.clientId,
		taken.resource,
	);
	if (narrowsGrant(existing, scopes, bound)) {
		await ctx.store.revokeGrant(existing.id, now);
	}
	return openGrant(ctx, userId, taken, scopes, bound, now);
}
