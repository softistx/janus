/** `grants.undoApproval`: takes back what one approval gave, when nothing changed the grant since. */

import {
	type OAuthApprovalReceipt,
	type ParsedApproval,
	parseApprovalReceipt,
} from './approval-receipt';
import { emitOAuthEvent } from './events';
import { holdsState } from './grant-state';
import type { ServerContext } from './options';

/**
 * What `undoApproval` found:
 *
 * - `restored` — the grant holds what it held before the approval;
 * - `revoked` — the grant is revoked, with its tokens: the approval created
 *   it, or its code was spent already or lapsed;
 * - `changed` — the grant was approved again since: it is left as it is;
 * - `gone` — the grant is revoked, deleted, or not the user's.
 */
export type OAuthApprovalUndoOutcome =
	'restored' | 'revoked' | 'changed' | 'gone';

const REASON = 'approval.undone';

/** The store's `undo` capability, or a `TypeError` naming the method it lacks. */
function capability(ctx: ServerContext) {
	const { withdrawApproval, restoreGrant } = ctx.store;
	if (withdrawApproval === undefined) {
		throw new TypeError('the store has no withdrawApproval() method');
	}
	if (restoreGrant === undefined) {
		throw new TypeError('the store has no restoreGrant() method');
	}
	return {
		withdraw: withdrawApproval.bind(ctx.store),
		restore: restoreGrant.bind(ctx.store),
	};
}

/** The write lost: says what stands instead. */
async function standingOutcome(
	ctx: ServerContext,
	approval: ParsedApproval,
	now: Date,
): Promise<OAuthApprovalUndoOutcome> {
	const grant = await ctx.store.findGrant(approval.grantId);
	if (grant !== null && grant.userId !== approval.userId) return 'gone';
	if (grant === null || grant.revokedAt !== null) {
		// An earlier attempt may have stopped before closing the tokens.
		await ctx.store.revokeGrant(approval.grantId, now);
		return 'gone';
	}
	return approval.previous !== null && holdsState(grant, approval.previous)
		? 'restored'
		: 'changed';
}

export async function undoApproval(
	ctx: ServerContext,
	user: { readonly id: string },
	receipt: OAuthApprovalReceipt,
): Promise<OAuthApprovalUndoOutcome> {
	const store = capability(ctx);
	const approval = parseApprovalReceipt(receipt);
	if (approval.userId !== user.id) return 'gone';
	const { grantId, clientId, previous, userId } = approval;
	const withdrawn = await store.withdraw(approval.by, grantId, ctx.clock.now());
	// Read after the withdrawal: a record purged meanwhile counts as lapsed.
	const now = ctx.clock.now();
	// Tokens do not record their approval, so a code that was spent, or may
	// have been, leaves only revocation to close what it opened.
	const spent =
		withdrawn === 'spent' ||
		(withdrawn === 'absent' && now >= approval.expiresAt);
	const target = spent ? null : previous;
	const left = { ...approval.left, id: grantId, userId };
	if (!(await store.restore(left, target, now))) {
		return standingOutcome(ctx, approval, now);
	}
	if (target === null) {
		try {
			await ctx.store.revokeGrant(grantId, now);
		} finally {
			// The grant is revoked whatever the sweep did; a listener never throws here.
			await emitOAuthEvent(ctx, {
				type: 'oauth.grant.revoked',
				clientId,
				userId,
				data: { grantId, reason: REASON },
			});
		}
		return 'revoked';
	}
	await emitOAuthEvent(ctx, {
		type: 'oauth.grant.restored',
		clientId,
		userId,
		data: {
			grantId,
			resource: approval.resource,
			scopes: [...target.scopes],
			reason: REASON,
		},
	});
	return 'restored';
}
