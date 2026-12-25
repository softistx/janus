import type { OAuthApprovalUndo, OAuthStore } from '../../../store/types';

type UndoStore = OAuthStore & Required<OAuthApprovalUndo>;

const isUndoStore = (store: OAuthStore): store is UndoStore =>
	store.withdrawApproval !== undefined && store.restoreGrant !== undefined;

/**
 * The store with its `undo` capability, `null` when it has none (the case then
 * passes untried), or a failure when it has only half: the suite never runs a
 * half capability.
 */
export function undoStoreOf(store: OAuthStore): UndoStore | null {
	if (isUndoStore(store)) return store;
	const { withdrawApproval, restoreGrant } = store;
	if (withdrawApproval === undefined && restoreGrant === undefined) return null;
	throw new Error(
		'the store has only one of withdrawApproval() and restoreGrant(): the undo capability is both methods or neither',
	);
}
