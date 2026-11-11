import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const at = (iso: string) => new Date(iso);
const t = at('2026-03-01T00:00:00.000Z');

export const invitationScopeCases: readonly InvitationCase[] = [
	{
		id: 'invitations.get',
		group,
		name: 'findInvitation answers the invitation with the scope it was stored in, and null for an id nobody stored',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const mine = invitation({ scope });
			const theirs = invitation({ scope: `other-${mintId()}` });
			await store.insertInvitation(mine);
			await store.insertInvitation(theirs);

			const found = await store.findInvitation(mine.id);
			equal(found, mine, 'findInvitation: the invitation as written');
			equal(found?.scope, scope, 'findInvitation: it carries its scope');
			equal(
				(await store.findInvitation(theirs.id))?.scope === scope,
				false,
				'findInvitation: an invitation of another scope is not of this one',
			);
			isNull(
				await store.findInvitation(mintId()),
				'findInvitation: an unknown id is null',
			);
		},
	},
	{
		id: 'invitations.count-pending',
		group,
		name: 'countPendingInvitations counts one scope’s pending invitations that have not lapsed, and 0 for none',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const now = at('2026-06-01T00:00:00.000Z');
			const standing = invitation({ scope });
			const lapsed = invitation({
				scope,
				expiresAt: at('2026-05-01T00:00:00.000Z'),
			});
			const atNow = invitation({ scope, expiresAt: now });
			const revoked = invitation({ scope });
			await store.insertInvitation(standing);
			await store.insertInvitation(lapsed);
			await store.insertInvitation(atNow);
			await store.insertInvitation(revoked);
			await store.insertInvitation(invitation({ scope: 'elsewhere' }));
			await store.updateInvitation(revoked.id, 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});

			equal(
				await store.countPendingInvitations(scope, now),
				1,
				'countPendingInvitations: only the standing pending invitation, one expiring exactly now is lapsed',
			);
			equal(
				await store.countPendingInvitations(`none-${mintId()}`, now),
				0,
				'countPendingInvitations: a scope without invitations is 0',
			);
		},
	},
	{
		id: 'invitations.delete-scope',
		group,
		name: 'deleteScopeInvitations deletes every invitation of one scope, whatever its status, and answers how many',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const kept = invitation({ scope: 'elsewhere' });
			const revoked = invitation({ scope });
			await store.insertInvitation(invitation({ scope }));
			await store.insertInvitation(revoked);
			await store.insertInvitation(kept);
			await store.updateInvitation(revoked.id, 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});

			equal(
				await store.deleteScopeInvitations(scope),
				2,
				'deleteScopeInvitations: both are deleted',
			);
			equal(
				await store.deleteScopeInvitations(scope),
				0,
				'deleteScopeInvitations: a replay answers 0',
			);
			equal(
				await store.findInvitation(kept.id),
				kept,
				'deleteScopeInvitations: another scope is left alone',
			);
		},
	},
	{
		id: 'invitations.delete-expired',
		group,
		name: 'deleteExpiredInvitations, when implemented, deletes invitations expiring at or before the instant and answers how many',
		async run({ store }) {
			if (store.deleteExpiredInvitations === undefined) return;
			const old = invitation({ expiresAt: at('2026-01-10T00:00:00.000Z') });
			const edge = invitation({ expiresAt: at('2026-02-01T00:00:00.000Z') });
			const live = invitation({ expiresAt: at('2026-03-01T00:00:00.000Z') });
			await store.insertInvitation(old);
			await store.insertInvitation(edge);
			await store.insertInvitation(live);

			equal(
				await store.deleteExpiredInvitations(at('2026-02-01T00:00:00.000Z')),
				2,
				'deleteExpiredInvitations: at or before the instant',
			);
			equal(
				await store.findInvitation(live.id),
				live,
				'deleteExpiredInvitations: a later one is kept',
			);
		},
	},
];
