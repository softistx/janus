import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';

export const invitationImportedCases: readonly InvitationCase[] = [
	{
		id: 'invitations.insert.imported',
		group,
		name: 'insertInvitation stores an imported accepted record and a revoked one with a codeHash that is not hex ("import:…") verbatim, and findInvitationByCodeHash finds each by it',
		async run({ store }) {
			const accepted = invitation({
				status: 'accepted',
				codeHash: `import:${'a1'.repeat(32)}`,
				acceptedBy: mintId(),
				acceptedAt: new Date('2026-02-01T00:00:00.000Z'),
				expiresAt: new Date('2026-01-08T00:00:00.000Z'),
			});
			const revoked = invitation({
				status: 'revoked',
				codeHash: `import:${'b2'.repeat(32)}`,
				revokedAt: new Date('2026-02-02T00:00:00.000Z'),
				revokedBy: mintId(),
				expiresAt: new Date('2026-01-08T00:00:00.000Z'),
			});
			for (const record of [accepted, revoked]) {
				equal(
					await store.insertInvitation(record),
					true,
					'insertInvitation: an imported record answers true',
				);
			}

			for (const record of [accepted, revoked]) {
				equal(
					await store.findInvitation(record.id),
					record,
					`findInvitation: the ${record.status} record as written`,
				);
				equal(
					await store.findInvitationByCodeHash(record.codeHash),
					record,
					`findInvitationByCodeHash: the ${record.status} record, found by its "import:" hash`,
				);
			}
		},
	},
];
