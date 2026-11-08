import type { InvitationRecord } from '../port/types';
import type { Invitation } from '../types';

/** An invitation as application code sees it: the record without its code's hash and its version. */
export function toInvitation(record: InvitationRecord): Invitation {
	const { codeHash: _hash, version: _version, ...invitation } = record;
	return invitation;
}
