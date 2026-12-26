/** `grants.undoApproval`: takes back what one approval gave, when nothing changed the grant since. */

import type { OAuthApprovalWithdrawal } from '../store/types';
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
 *   it, its code was spent already or lapsed, or its stored authorization
 *   details cannot be read, so nothing is restored from or compared with them;
 * - `changed` — the grant was approved again since: it is left as it is;
 * - `gone` — the grant is revoked, deleted, or not the user's.
 */
export type OAuthApprovalUndoOutcome =
	'restored' | 'revoked' | 'changed' | 'gone';

/** The member of `OAuthGrants` that takes an approval back. */
export interface OAuthGrantUndo {
	/**
	 * Takes back what one approval of the user gave, from the `receipt` that
	 * `approve` or `approveDevice` answered: the grant it created is revoked,
	 * a grant it widened holds again its earlier scopes, authorization details
	 * and bound object. The grant is written only when it still is as that
	 * approval left it, and revoked rather than restored when the approval's
	 * code was spent or lapsed. A `TypeError`, before any write, for a
	 * malformed receipt or a store without the `undo` capability
	 * (`withdrawApproval`, `restoreGrant`).
	 */
	undoApproval(
		user: { readonly id: string },
		receipt: OAuthApprovalReceipt,
	): Promise<OAuthApprovalUndoOutcome>;
}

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

/** Closes the tokens of a grant the undo revokes, and tells of it. */
async function closeUndone(
	ctx: ServerContext,
	{ grantId, clientId, userId }: ParsedApproval,
	now: Date,
): Promise<'revoked'> {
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

/**
 * The write lost: says what stands instead. A code that was spent leaves live
 * tokens, so a grant back at the state before it is revoked, never answered
 * `restored`. A grant whose details cannot be read is revoked and answered
 * `revoked`, even for a stale receipt: whether a later approval changed it
 * cannot be told.
 */
async function standingOutcome(
	ctx: ServerContext,
	approval: ParsedApproval,
	withdrawn: OAuthApprovalWithdrawal,
	now: Date,
): Promise<OAuthApprovalUndoOutcome> {
	const grant = await ctx.store.findGrant(approval.grantId, {
		markUnreadable: true,
	});
	if (grant !== null && grant.userId !== approval.userId) return 'gone';
	if (grant === null || grant.revokedAt !== null) {
		// An earlier attempt may have stopped before closing the tokens.
		await ctx.store.revokeGrant(approval.grantId, now);
		return 'gone';
	}
	// What it holds cannot be compared with anything: only revoking is safe.
	if (grant.detailsUnreadable === true) return closeUndone(ctx, approval, now);
	if (approval.previous === null || !holdsState(grant, approval.previous)) {
		return 'changed';
	}
	return withdrawn === 'spent' ? closeUndone(ctx, approval, now) : 'restored';
}

async function undoApproval(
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
		return standingOutcome(ctx, approval, withdrawn, now);
	}
	if (target === null) return closeUndone(ctx, approval, now);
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

export const createGrantUndo = (ctx: ServerContext): OAuthGrantUndo => ({
	undoApproval: (user, receipt) => undoApproval(ctx, user, receipt),
});
