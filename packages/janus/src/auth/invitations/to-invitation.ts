import type { InvitationRecord } from '../port/types';
import type { Invitation, InvitationPreview } from '../types';

/**
 * An invitation as application code sees it: the record without its code's
 * hash and its version. `firstType` is the type a record stored without one
 * reads as: the first listed in `invitations.type`.
 */
export function toInvitation(
	record: InvitationRecord,
	firstType: string,
): Invitation {
	const {
		codeHash: _hash,
		version: _version,
		ref,
		type,
		revokedBy,
		resentBy,
		...invitation
	} = record;
	return {
		...invitation,
		ref: ref ?? null,
		type: type ?? firstType,
		revokedBy: revokedBy ?? null,
		resentBy: resentBy ?? null,
	};
}

/** What a code's holder sees before accepting: no inviter, no status internals. */
export function toPreview(
	record: InvitationRecord,
	type: string,
	needsPassword: boolean,
): InvitationPreview {
	return {
		id: record.id,
		scope: record.scope,
		email: record.email,
		name: record.name,
		role: record.role,
		locale: record.locale,
		type,
		expiresAt: record.expiresAt,
		needsPassword,
	};
}
