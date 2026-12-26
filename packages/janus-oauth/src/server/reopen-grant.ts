/** The grant a consent opens: re-opening the user's standing one, after closing what a narrower consent must not leave alive. */

import { mintId } from '@softistx/janus';
import type { OAuthBound, OAuthGrantRecord } from '../store/types';
import { isDetailSubset } from './authorization-details/canonical';
import { assertGrantDetailsStored } from './authorization-details/stored';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { sameBound } from './bound';
import type { ServerContext } from './options';
import {
	closeAsRead,
	REPLACE_TRIES,
	replaceGrant,
	replaces,
} from './replace-grant';
import { usableGrant } from './usable-grant';

/** What a consent is for: the client and the resource of the request. */
interface Taken {
	readonly clientId: string;
	readonly resource: string;
}

/**
 * Whether `existing` must be swept first: the new consent allows fewer scopes,
 * leaves out an authorization detail the grant holds (compared canonically: a
 * consent replaces the grant's details, so a token's must stay within the
 * grant's), or binds another object.
 */
export function narrowsGrant(
	existing: OAuthGrantRecord | null,
	scopes: readonly string[],
	bound: OAuthBound | undefined,
	authorizationDetails: readonly OAuthAuthorizationDetail[] = [],
): boolean {
	return (
		existing !== null &&
		(existing.scopes.some((s) => !scopes.includes(s)) ||
			!isDetailSubset(
				existing.authorizationDetails ?? [],
				authorizationDetails,
			) ||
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
	authorizationDetails: readonly OAuthAuthorizationDetail[] = [],
) {
	return ctx.store.upsertGrant({
		id,
		userId,
		clientId: taken.clientId,
		resource: taken.resource,
		scopes: [...scopes],
		...(authorizationDetails.length === 0
			? {}
			: { authorizationDetails: structuredClone([...authorizationDetails]) }),
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
		...(bound === undefined ? {} : { bound }),
	});
}

/**
 * The standing grant a consent wrote over in place, `null` when the grant it
 * opened is another one: what an undo of the approval writes back.
 */
export function writtenOver(
	standing: OAuthGrantRecord | null,
	grant: OAuthGrantRecord,
): OAuthGrantRecord | null {
	return standing !== null &&
		standing.revokedAt === null &&
		standing.id === grant.id
		? standing
		: null;
}

/**
 * The details the grant holds after a consent: the consented ones, or the
 * standing grant's when the request asked for none (whether the consent
 * omits `authorizationDetails` or passes `[]`), so a scope-only consent does
 * not strip them. A revoked grant passes none on.
 */
export function settledDetails(
	consented: readonly OAuthAuthorizationDetail[],
	askedNone: boolean,
	standing: OAuthGrantRecord | null,
): readonly OAuthAuthorizationDetail[] {
	if (!askedNone || consented.length > 0) return consented;
	return standing?.revokedAt === null
		? (standing.authorizationDetails ?? [])
		: [];
}

/** A consent allows at least one scope or detail: nothing would narrow the standing grant to nothing and revoke it. */
export function assertAllows(
	scopes: readonly string[],
	details: readonly OAuthAuthorizationDetail[],
	where: string,
): void {
	if (scopes.length === 0 && details.length === 0) {
		throw new TypeError(
			`${where}: scopes is empty: refuse an empty consent (invalid_scope) before opening a grant`,
		);
	}
}

/**
 * A narrower consent, or one bound to another object, must not leave the
 * earlier tokens alive: close the grant, sweep them, then re-open it. A
 * standing grant is written over, or closed, only as it was read, and read
 * again when another write came first; after the last try no detail is
 * inherited, so none that was taken meanwhile is written back. `previous` is
 * `null` unless the write proves what it replaced, or the store has no `undo`
 * capability to use it.
 */
export async function reopenGrant(
	ctx: ServerContext,
	userId: string,
	taken: Taken,
	scopes: readonly string[],
	bound: OAuthBound | undefined,
	now: Date,
	consented: readonly OAuthAuthorizationDetail[] = [],
	askedNone = false,
) {
	assertAllows(scopes, consented, 'reopenGrant');
	for (let tries = 1; ; tries += 1) {
		const found = await ctx.store.findUserGrant(
			userId,
			taken.clientId,
			taken.resource,
		);
		const existing = usableGrant(found, 'findUserGrant');
		const unread = replaces(ctx) && tries > REPLACE_TRIES;
		const authorizationDetails = settledDetails(
			consented,
			askedNone,
			unread ? null : existing,
		);
		const narrows = narrowsGrant(existing, scopes, bound, authorizationDetails);
		if (replaces(ctx) && existing?.revokedAt === null && !narrows && !unread) {
			const grant = await replaceGrant(
				ctx,
				existing,
				{ scopes, bound, authorizationDetails },
				now,
			);
			if (grant === null) continue;
			await assertGrantDetailsStored(
				ctx,
				grant,
				authorizationDetails,
				existing,
				'approve',
			);
			return { grant, previous: existing };
		}
		if (existing !== null && narrows) {
			if (!unread && !(await closeAsRead(ctx, existing, now))) continue;
			await ctx.store.revokeGrant(existing.id, now);
		}
		const grant = await openGrant(
			ctx,
			userId,
			taken,
			scopes,
			bound,
			now,
			undefined,
			authorizationDetails,
		);
		await assertGrantDetailsStored(
			ctx,
			grant,
			authorizationDetails,
			existing,
			'approve',
		);
		return {
			grant,
			previous: replaces(ctx) ? null : writtenOver(existing, grant),
		};
	}
}
