/**
 * What undoing an approval refuses. Each `@ts-expect-error` is a mistake that
 * must not compile. Checked by `bun check`, never run.
 */

import {
	createMemoryOAuthStore,
	type OAuthApprovalReceipt,
	type OAuthApprovalRef,
	type OAuthApprovalUndoOutcome,
	type OAuthApprovalWithdrawal,
	type OAuthGrantMatch,
	type OAuthGrantState,
	type OAuthStore,
} from '../../../src/index';
import { oauth } from '../setup';

declare const user: { readonly id: string };

// What compiles: the receipt of an approval, kept as JSON, undoes it.
const { receipt } = await oauth.approve(user, 'request-1');
const device = await oauth.approveDevice(user, 'WDJB-MJHT');
const kept: OAuthApprovalReceipt = JSON.parse(JSON.stringify(receipt));
const outcome: OAuthApprovalUndoOutcome = await oauth.grants.undoApproval(
	user,
	kept,
);
void outcome;
await oauth.grants.undoApproval(user, device.receipt);

// The outcome is one of four answers, not a boolean.
// @ts-expect-error an outcome is not a boolean
const done: boolean = await oauth.grants.undoApproval(user, receipt);
void done;

// The undo is for the user who approved: a user, not an id.
// @ts-expect-error a user id is not a user
void oauth.grants.undoApproval(user.id, receipt);

// The whole receipt, not the grant's id.
// @ts-expect-error a grant id is not a receipt
void oauth.grants.undoApproval(user, receipt.grantId);

// A receipt holds dates as ISO strings.
const dated: OAuthApprovalReceipt = {
	...receipt,
	// @ts-expect-error expiresAt is a string
	expiresAt: new Date(),
};
void dated;

// An approval is one record: a code, or a device authorization.
// @ts-expect-error not both
const both: OAuthApprovalRef = { codeHash: 'a', deviceCodeHash: 'b' };
void both;
// @ts-expect-error not neither
const neither: OAuthApprovalRef = {};
void neither;

// A store may leave the capability out.
const {
	withdrawApproval: _withdraw,
	restoreGrant: _restore,
	...without
} = createMemoryOAuthStore();
const lean: OAuthStore = without;
void lean;

// Its methods answer what the server tells apart.
const full = createMemoryOAuthStore();
const state: OAuthGrantState = { scopes: ['read'], updatedAt: new Date() };
const match: OAuthGrantMatch = {
	...state,
	id: receipt.grantId,
	userId: user.id,
};
const withdrawn: OAuthApprovalWithdrawal | undefined =
	await full.withdrawApproval?.({ codeHash: 'a' }, match.id, new Date());
void withdrawn;
// `previous` is stated: `null` revokes, it is never left out.
// @ts-expect-error restoreGrant needs `previous` and `at`
void full.restoreGrant?.(match, new Date());
