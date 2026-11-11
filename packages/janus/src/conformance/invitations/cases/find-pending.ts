import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const lapsedAt = new Date('2026-05-01T00:00:00.000Z');
const t = new Date('2026-03-01T00:00:00.000Z');

export const invitationFindPendingCases: readonly InvitationCase[] = [
	{
		id: 'invitations.find-pending',
		group,
		name: 'findPendingInvitation answers the pending invitation of an address in a scope, lapsed or not, and null for none',
		async run({ store }) {
			if (store.findPendingInvitation === undefined) return;
			const scope = `org-${mintId()}`;
			const standing = invitation({ scope });
			const lapsed = invitation({ scope, expiresAt: lapsedAt });
			const revoked = invitation({ scope });
			const accepted = invitation({ scope });
			for (const record of [standing, lapsed, revoked, accepted]) {
				await store.insertInvitation(record);
			}
			const otherScope = `other-${mintId()}`;
			const elsewhere = invitation({
				scope: otherScope,
				email: standing.email,
			});
			await store.insertInvitation(elsewhere);
			await store.updateInvitation(revoked.id, 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});
			await store.updateInvitation(accepted.id, 0, {
				updatedAt: t,
				status: 'accepted',
				acceptedAt: t,
				acceptedBy: mintId(),
			});

			equal(
				await store.findPendingInvitation(scope, standing.email),
				standing,
				'findPendingInvitation: the pending invitation, verbatim',
			);
			equal(
				await store.findPendingInvitation(scope, lapsed.email),
				lapsed,
				'findPendingInvitation: a lapsed pending invitation is still pending',
			);
			isNull(
				await store.findPendingInvitation(scope, revoked.email),
				'findPendingInvitation: a revoked invitation is not pending',
			);
			isNull(
				await store.findPendingInvitation(scope, accepted.email),
				'findPendingInvitation: an accepted invitation is not pending',
			);
			equal(
				await store.findPendingInvitation(otherScope, standing.email),
				elsewhere,
				'findPendingInvitation: another scope answers its own record',
			);
			isNull(
				await store.findPendingInvitation(scope, standing.email.toUpperCase()),
				'findPendingInvitation: the address is compared exactly, as stored',
			);
			isNull(
				await store.findPendingInvitation(`none-${mintId()}`, standing.email),
				'findPendingInvitation: another scope is null',
			);
			isNull(
				await store.findPendingInvitation(
					scope,
					`nobody-${mintId()}@example.com`,
				),
				'findPendingInvitation: another address is null',
			);
		},
	},
];
