/** The grant a consent opens: re-opening the user's standing one, after closing what a narrower consent must not leave alive. */

import { mintId } from '@softistx/janus';
import type { OAuthBound, OAuthGrantRecord, SecretHash } from '../store/types';
import { isDetailSubset } from './authorization-details/canonical';
import { assertGrantDetailsStored } from './authorization-details/stored';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { sameBound } from './bound';
import { OAuthError } from './errors';
import type { ServerContext } from './options';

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
): existing is OAuthGrantRecord {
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
function writtenOver(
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
 * not strip them.
 */
export function settledDetails(
	consented: readonly OAuthAuthorizationDetail[],
	askedNone: boolean,
	standing: OAuthGrantRecord | null,
): readonly OAuthAuthorizationDetail[] {
	return askedNone && consented.length === 0
		? (standing?.authorizationDetails ?? [])
		: consented;
}

/** A consent allows at least one scope or detail: nothing would narrow the standing grant to nothing and revoke it. */
function assertAllows(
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
 * earlier tokens alive: sweep them, then re-open the grant.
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
	const existing = await ctx.store.findUserGrant(
		userId,
		taken.clientId,
		taken.resource,
	);
	const authorizationDetails = settledDetails(consented, askedNone, existing);
	if (narrowsGrant(existing, scopes, bound, authorizationDetails)) {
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
	return { grant, previous: writtenOver(existing, grant) };
}

/** What `settleApproval` needs: the approval just won and the grant it names. */
interface Approval {
	readonly userId: string;
	readonly pending: Taken;
	/** The user's standing grant when the approval was decided, `null` for a first consent. */
	readonly standing: OAuthGrantRecord | null;
	readonly scopes: readonly string[];
	readonly bound: OAuthBound | undefined;
	/**
	 * The authorization details the grant holds once the approval settles:
	 * the consented ones, or the standing grant's when the request asked for
	 * none (`settledDetails`). A detail the standing grant
	 * holds that is missing here narrows it.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	readonly now: Date;
	/** The id the decision named: the standing grant's, or a new one. */
	readonly grantId: string;
	/** The approval just won, which a narrowing revoke must not spend. */
	readonly spare: SecretHash;
}

/**
 * After a device approval won its decision: a narrower consent closes the
 * earlier tokens and the other held approvals (sparing this one), then the
 * grant is re-opened. `invalid_request` when a concurrent first consent
 * created the grant under another id, which the decided approval does not name.
 */
export async function settleApproval(ctx: ServerContext, approval: Approval) {
	const { userId, pending, standing, scopes, bound, now, grantId } = approval;
	const details = approval.authorizationDetails;
	assertAllows(scopes, details, 'settleApproval');
	if (narrowsGrant(standing, scopes, bound, details)) {
		await ctx.store.revokeGrant(standing.id, now, { spare: approval.spare });
	}
	// The standing grant's own id is never offered for insertion: if it was
	// revoked since the decision, the store answers another id and the
	// approval is refused as raced, never given a revoked id back.
	const offered =
		standing !== null && grantId === standing.id ? mintId() : grantId;
	const grant = await openGrant(
		ctx,
		userId,
		pending,
		scopes,
		bound,
		now,
		offered,
		details,
	);
	await assertGrantDetailsStored(
		ctx,
		grant,
		details,
		standing,
		'approveDevice',
	);
	if (grant.id !== grantId) {
		throw new OAuthError(
			'invalid_request',
			'another consent for this client raced this one: ask the device for a new code',
		);
	}
	return { grant, previous: writtenOver(standing, grant) };
}
