/** The `undo` capability: an approval closed, a grant written back. */

import { holdsState } from '../../server/grant-state';
import type {
	OAuthApprovalRef,
	OAuthApprovalUndo,
	OAuthApprovalWithdrawal,
	OAuthGrantId,
	OAuthGrantRecord,
	OAuthGrantState,
} from '../types';
import type { MemoryContext } from './context';
import { hashed } from './records';

function withdrawCode(
	state: MemoryContext,
	codeHash: string,
	grantId: OAuthGrantId,
): OAuthApprovalWithdrawal {
	const held = state.codes.get(codeHash);
	if (held === undefined || held.grantId !== grantId) return 'absent';
	if (held.consumedAt !== null) return 'spent';
	state.codes.delete(codeHash);
	return 'withdrawn';
}

function withdrawDevice(
	state: MemoryContext,
	deviceCodeHash: string,
	grantId: OAuthGrantId,
): OAuthApprovalWithdrawal {
	const held = state.devices.get(deviceCodeHash);
	if (held === undefined || held.grantId !== grantId) return 'absent';
	// Never `absent` for a record found: the server reads that as withdrawn already.
	if (held.consumedAt !== null || held.status === 'pending') return 'spent';
	state.devices.set(deviceCodeHash, { ...held, status: 'denied' });
	return 'withdrawn';
}

function withdraw(
	state: MemoryContext,
	by: OAuthApprovalRef,
	grantId: OAuthGrantId,
): OAuthApprovalWithdrawal {
	if (by.codeHash !== undefined) {
		hashed(by.codeHash, 'codeHash');
		return withdrawCode(state, by.codeHash, grantId);
	}
	hashed(by.deviceCodeHash, 'deviceCodeHash');
	return withdrawDevice(state, by.deviceCodeHash, grantId);
}

/** `grant` with a consent's members replaced by `state`'s. */
function written(
	grant: OAuthGrantRecord,
	state: OAuthGrantState,
): OAuthGrantRecord {
	const { bound, authorizationDetails, ...rest } = grant;
	return {
		...rest,
		scopes: [...state.scopes],
		updatedAt: new Date(state.updatedAt.getTime()),
		...(state.bound === undefined ? {} : { bound: { ...state.bound } }),
		...(state.authorizationDetails === undefined
			? {}
			: {
					authorizationDetails: structuredClone(state.authorizationDetails),
				}),
	};
}

export function undoStore(state: MemoryContext): Required<OAuthApprovalUndo> {
	return {
		async withdrawApproval(by, grantId) {
			return withdraw(state, by, grantId);
		},
		async restoreGrant(left, previous, at) {
			const grant = state.grants.get(left.id);
			if (
				grant === undefined ||
				grant.userId !== left.userId ||
				grant.revokedAt !== null ||
				!holdsState(grant, left)
			) {
				return false;
			}
			state.grants.set(
				left.id,
				previous === null
					? { ...grant, revokedAt: new Date(at.getTime()) }
					: written(grant, previous),
			);
			return true;
		},
	};
}
