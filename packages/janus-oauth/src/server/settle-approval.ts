/** The grant a won device approval opens: `reopen-grant.ts`, for a decision already written. */

import { mintId } from '@softistx/janus';
import type { OAuthBound, OAuthGrantRecord, SecretHash } from '../store/types';
import { assertGrantDetailsStored } from './authorization-details/stored';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import {
	assertAllows,
	narrowsGrant,
	openGrant,
	writtenOver,
} from './reopen-grant';
import { closeAsRead, replaceGrant, replaces } from './replace-grant';

/** What `settleApproval` needs: the approval just won and the grant it names. */
interface Approval {
	readonly userId: string;
	readonly pending: { readonly clientId: string; readonly resource: string };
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
	/** What `withdrawApproval` names it by, should its grant write lose. */
	readonly deviceCodeHash: SecretHash;
}

const raced = () =>
	new OAuthError(
		'invalid_request',
		'another consent for this client raced this one: ask the device for a new code',
	);

/**
 * Closes a decided approval whose grant write lost. A device that already
 * holds tokens from it gets them revoked with the grant: the user is told the
 * approval failed, and of the revocation unless the grant was closed already.
 */
async function closeRaced(ctx: ServerContext, approval: Approval) {
	const { userId, pending, grantId, deviceCodeHash, now } = approval;
	const withdrawn = await ctx.store.withdrawApproval?.(
		{ deviceCodeHash },
		grantId,
		now,
	);
	if (withdrawn !== 'spent') return;
	// Told unless it is known to have been closed already: a failed read tells.
	let stood = true;
	try {
		try {
			const found = await ctx.store.findGrant(grantId, {
				markUnreadable: true,
			});
			stood = found?.revokedAt === null;
		} finally {
			await ctx.store.revokeGrant(grantId, ctx.clock.now());
		}
	} finally {
		if (stood) {
			await emitOAuthEvent(ctx, {
				type: 'oauth.grant.revoked',
				clientId: pending.clientId,
				userId,
				data: { grantId, reason: 'approval.raced' },
			});
		}
	}
}

/**
 * After a device approval won its decision: a narrower consent closes the
 * earlier tokens and the other held approvals (sparing this one), then the
 * grant is re-opened. `invalid_request` when the decided approval does not
 * hold: a concurrent first consent created the grant under another id, which
 * it does not name, or the standing grant changed since it was read.
 */
export async function settleApproval(ctx: ServerContext, approval: Approval) {
	const { userId, pending, standing, scopes, bound, now, grantId } = approval;
	const details = approval.authorizationDetails;
	assertAllows(scopes, details, 'settleApproval');
	// An approval that names the standing grant does not narrow it.
	if (
		replaces(ctx) &&
		standing?.revokedAt === null &&
		standing.id === grantId
	) {
		const grant = await replaceGrant(
			ctx,
			standing,
			{ scopes, bound, authorizationDetails: details },
			now,
		);
		if (grant === null) {
			await closeRaced(ctx, approval);
			throw raced();
		}
		await assertGrantDetailsStored(
			ctx,
			grant,
			details,
			standing,
			'approveDevice',
		);
		return { grant, previous: standing };
	}
	if (standing !== null && narrowsGrant(standing, scopes, bound, details)) {
		if (!(await closeAsRead(ctx, standing, now))) {
			await closeRaced(ctx, approval);
			throw raced();
		}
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
	if (grant.id !== grantId) throw raced();
	return {
		grant,
		previous: replaces(ctx) ? null : writtenOver(standing, grant),
	};
}
