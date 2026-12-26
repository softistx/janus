/** The re-check the token grants make before they mint: grant standing, user active, scopes and details capped. */

import type { OAuthGrantRecord } from '../store/types';
import { detailsWithin } from './authorization-details/narrow';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { usableGrant } from './usable-grant';

/** What a record may still open: the scopes and the authorization details the standing grant still allows. */
export interface StandingAccess {
	/** The standing grant, as read on this call. */
	readonly grant: OAuthGrantRecord;
	readonly scopes: string[];
	readonly authorizationDetails: OAuthAuthorizationDetail[];
}

/**
 * The part of `held` that `allowed` still contains: each detail compared in
 * its canonical form (a re-encoded detail is no standing one).
 */
export function standingDetails(
	held: readonly OAuthAuthorizationDetail[],
	allowed: readonly OAuthAuthorizationDetail[],
): OAuthAuthorizationDetail[] {
	return detailsWithin(held, allowed);
}

/**
 * The scopes and the authorization details a record may still open: those it
 * carries that the standing grant still allows. Either kind keeps it alive,
 * so a record with details and no scopes exchanges. Throws `invalid_grant`
 * when the grant is gone or revoked, the user is gone or inactive, or neither
 * a scope nor a detail is left (a narrower re-consent).
 */
export async function standingAccess(
	ctx: ServerContext,
	record: {
		readonly grantId: string;
		readonly userId: string;
		readonly scopes: readonly string[];
		/** When the record was issued: a code older than its grant is refused (defence in depth). Read for codes only: tokens of several instances can differ by a few milliseconds, and a device authorization's request time can predate the first consent. */
		readonly createdAt?: Date;
		readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	},
	what: 'code' | 'token' | 'device authorization',
): Promise<StandingAccess> {
	const failed = (description: string) =>
		new OAuthError('invalid_grant', description);
	const grant = usableGrant(
		await ctx.store.findGrant(record.grantId),
		'findGrant',
	);
	if (grant === null || grant.revokedAt !== null) {
		throw failed('the grant was revoked');
	}
	if (
		what === 'code' &&
		record.createdAt !== undefined &&
		record.createdAt < grant.createdAt
	) {
		throw failed('the grant was replaced since this record was issued');
	}
	const user = await ctx.auth.findUser(record.userId);
	if (user === null || !user.active)
		throw failed('the user is gone or inactive');
	const scopes = record.scopes.filter((s) => grant.scopes.includes(s));
	const held = record.authorizationDetails ?? [];
	const authorizationDetails = standingDetails(
		held,
		grant.authorizationDetails ?? [],
	);
	if (scopes.length === 0 && authorizationDetails.length === 0) {
		throw failed(
			held.length === 0
				? `the grant no longer allows any scope of this ${what}`
				: `the grant no longer allows any scope or authorization detail of this ${what}`,
		);
	}
	return { grant, scopes, authorizationDetails };
}
