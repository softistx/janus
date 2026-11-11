import type { InvitationRecord } from '../../auth/port/types';
import { mintId } from '../../ids/id';

/** A pending invitation; override what a case is about. Each call gets its own address and code. */
export function invitation(
	overrides: Partial<InvitationRecord> = {},
): InvitationRecord {
	const id = overrides.id ?? mintId();
	return {
		id,
		scope: 'org-1',
		email: `${id}@example.com`,
		name: 'Ada',
		role: 'member',
		locale: null,
		ref: null,
		type: null,
		codeHash: id.replaceAll('-', '').padEnd(64, 'a'),
		invitedBy: mintId(),
		status: 'pending',
		version: 0,
		createdAt: new Date('2026-01-01T00:00:00.000Z'),
		updatedAt: new Date('2026-01-01T00:00:00.000Z'),
		expiresAt: new Date('2027-01-01T00:00:00.000Z'),
		acceptedBy: null,
		acceptedAt: null,
		revokedAt: null,
		revokedBy: null,
		resentBy: null,
		...overrides,
	};
}
