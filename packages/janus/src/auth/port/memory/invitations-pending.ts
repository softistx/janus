import type { InvitationId, InvitationRecord } from '../types';
import { copy } from './copy';

type Invitations = Map<InvitationId, InvitationRecord>;

export function holdsPending(
	byId: Invitations,
	record: InvitationRecord,
): boolean {
	for (const other of byId.values()) {
		if (
			other.id !== record.id &&
			other.status === 'pending' &&
			other.scope === record.scope &&
			other.email === record.email
		) {
			return true;
		}
	}
	return false;
}

export function findPendingInvitation(
	byId: Invitations,
	scope: string,
	email: string,
): InvitationRecord | null {
	for (const stored of byId.values()) {
		if (
			stored.status === 'pending' &&
			stored.scope === scope &&
			stored.email === email
		) {
			return copy(stored);
		}
	}
	return null;
}
