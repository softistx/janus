import type { InvitationRecord } from '../port/types';
import type { Invitation, InvitationPreview } from '../types';

/** An invitation as application code sees it: the record without its code's hash and its version. */
export function toInvitation(record: InvitationRecord): Invitation {
	const {
		codeHash: _hash,
		version: _version,
		ref,
		revokedBy,
		resentBy,
		...invitation
	} = record;
	return {
		...invitation,
		ref: ref ?? null,
		revokedBy: revokedBy ?? null,
		resentBy: resentBy ?? null,
	};
}

/** What a code's holder sees before accepting: no inviter, no status internals. */
export function toPreview(
	record: InvitationRecord,
	needsPassword: boolean,
): InvitationPreview {
	return {
		id: record.id,
		scope: record.scope,
		email: record.email,
		name: record.name,
		role: record.role,
		locale: record.locale,
		expiresAt: record.expiresAt,
		needsPassword,
	};
}
