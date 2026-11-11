import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const at = (iso: string) => new Date(iso);

export const invitationInsertCases: readonly InvitationCase[] = [
	{
		id: 'invitations.insert',
		group,
		name: 'insertInvitation stores an invitation that findInvitation and findInvitationByCodeHash answer verbatim, and null for an unknown id or hash',
		async run({ store }) {
			const record = invitation({
				locale: 'fr',
				name: 'Zoë “Z” Ünal',
				acceptedBy: mintId(),
				acceptedAt: at('2026-02-01T00:00:00.000Z'),
				revokedAt: at('2026-02-02T00:00:00.000Z'),
				status: 'revoked',
			});
			equal(
				await store.insertInvitation(record),
				true,
				'insertInvitation: a new invitation answers true',
			);

			equal(
				await store.findInvitation(record.id),
				record,
				'findInvitation: the invitation as written',
			);
			equal(
				await store.findInvitationByCodeHash(record.codeHash),
				record,
				'findInvitationByCodeHash: the invitation as written, whatever its status',
			);
			isNull(
				await store.findInvitation(mintId()),
				'findInvitation: an unknown id is null, not undefined',
			);
			isNull(
				await store.findInvitationByCodeHash('f'.repeat(64)),
				'findInvitationByCodeHash: an unknown hash is null, not undefined',
			);
		},
	},
	{
		id: 'invitations.insert.system',
		group,
		name: 'insertInvitation stores an invitation issued by the system (invitedBy: null) and reads it back as null, not as a missing field or a placeholder',
		async run({ store }) {
			const record = invitation({ invitedBy: null });
			equal(
				await store.insertInvitation(record),
				true,
				'insertInvitation: a system invitation answers true',
			);

			equal(
				(await store.findInvitation(record.id))?.invitedBy,
				null,
				'findInvitation: invitedBy is null',
			);
			equal(
				(await store.findInvitationByCodeHash(record.codeHash))?.invitedBy,
				null,
				'findInvitationByCodeHash: invitedBy is null',
			);
			const page = await store.listScopeInvitations(record.scope, {
				status: null,
				first: 10,
				after: null,
			});
			equal(
				page.items.find((item) => item.id === record.id)?.invitedBy,
				null,
				'listScopeInvitations: invitedBy is null',
			);
		},
	},
	{
		id: 'invitations.insert.type',
		group,
		name: 'insertInvitation keeps the user type as stored: a name stays that name and null stays null',
		async run({ store }) {
			const named = invitation({ type: 'guardian' });
			const legacy = invitation({ type: null });
			await store.insertInvitation(named);
			await store.insertInvitation(legacy);

			equal(
				(await store.findInvitation(named.id))?.type,
				'guardian',
				'findInvitation: the type as written',
			);
			equal(
				(await store.findInvitationByCodeHash(named.codeHash))?.type,
				'guardian',
				'findInvitationByCodeHash: the type as written',
			);
			equal(
				(await store.findInvitation(legacy.id))?.type,
				null,
				'findInvitation: a null type is returned as null, not dropped or filled in',
			);
		},
	},
	{
		id: 'invitations.insert.idempotent',
		group,
		name: 'insertInvitation is idempotent by id: a retry writes nothing, answers true and does not throw',
		async run({ store }) {
			const record = invitation();
			await store.insertInvitation(record);
			await store.updateInvitation(record.id, 0, {
				updatedAt: at('2026-03-01T00:00:00.000Z'),
				status: 'revoked',
				revokedAt: at('2026-03-01T00:00:00.000Z'),
			});

			equal(
				await store.insertInvitation({ ...record, name: 'replayed' }),
				true,
				'insertInvitation: a replay of a stored id answers true',
			);
			equal(
				(await store.findInvitation(record.id))?.name,
				record.name,
				'insertInvitation replayed should leave the stored invitation untouched',
			);
			equal(
				(await store.findInvitation(record.id))?.status,
				'revoked',
				'insertInvitation replayed should not bring a revoked invitation back',
			);
		},
	},
	{
		id: 'invitations.insert.one-pending',
		group,
		name: 'insertInvitation answers false when the scope and address already hold a pending invitation, and writes nothing',
		async run({ store }) {
			const first = invitation({ email: 'ada@example.com' });
			const second = invitation({ email: 'ada@example.com' });
			await store.insertInvitation(first);

			equal(
				await store.insertInvitation(second),
				false,
				'insertInvitation: a second pending invitation for the same scope and address is false',
			);
			isNull(
				await store.findInvitation(second.id),
				'insertInvitation: a refused invitation is not stored',
			);
			equal(
				await store.insertInvitation(
					invitation({ email: 'ada@example.com', scope: 'org-2' }),
				),
				true,
				'insertInvitation: the same address in another scope is allowed',
			);
			equal(
				await store.insertInvitation(invitation({ email: 'Ada@example.com' })),
				true,
				'insertInvitation: addresses are compared as stored bytes, the core normalises',
			);
		},
	},
	{
		id: 'invitations.insert.one-pending.concurrent',
		group,
		name: 'of 20 concurrent insertInvitation calls for one scope and address exactly one answers true and the others false, leaving one pending invitation',
		async run({ store }) {
			const records = Array.from({ length: 20 }, () =>
				invitation({ email: 'race@example.com' }),
			);

			const results = await Promise.all(
				records.map((record) => store.insertInvitation(record)),
			);

			equal(
				results.filter((won) => won).length,
				1,
				'insertInvitation: exactly one concurrent insert for a held scope and address should win',
			);
			equal(
				await store.countPendingInvitations(
					records[0]?.scope ?? '',
					new Date(0),
				),
				1,
				'countPendingInvitations: one pending invitation should remain',
			);
		},
	},
	{
		id: 'invitations.insert.after-final',
		group,
		name: 'a revoked or accepted invitation frees its scope and address for a new pending one',
		async run({ store }) {
			const old = invitation({ email: 'ada@example.com' });
			await store.insertInvitation(old);
			await store.updateInvitation(old.id, 0, {
				updatedAt: at('2026-03-01T00:00:00.000Z'),
				status: 'revoked',
				revokedAt: at('2026-03-01T00:00:00.000Z'),
			});

			const fresh = invitation({ email: 'ada@example.com' });
			equal(
				await store.insertInvitation(fresh),
				true,
				'insertInvitation: a revoked invitation no longer holds the address',
			);
			equal(
				(await store.findInvitation(old.id))?.status,
				'revoked',
				'insertInvitation: the revoked one is kept',
			);
		},
	},
];
