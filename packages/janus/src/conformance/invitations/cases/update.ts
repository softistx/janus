import { StoreConflict } from '../../../errors/janus-error';
import { mintId } from '../../../ids/id';
import { equal, isNull, isOurs, rejects } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const at = (iso: string) => new Date(iso);
const t = at('2026-03-01T00:00:00.000Z');

export const invitationUpdateCases: readonly InvitationCase[] = [
	{
		id: 'invitations.update',
		group,
		name: 'updateInvitation applies a patch under ifVersion, answers the record as written with version + 1, and leaves unnamed fields alone',
		async run({ store }) {
			const record = invitation({ locale: 'fr' });
			await store.insertInvitation(record);
			const by = mintId();

			const written = await store.updateInvitation(record.id, 0, {
				updatedAt: t,
				status: 'accepted',
				acceptedBy: by,
				acceptedAt: t,
			});
			const expected = {
				...record,
				version: 1,
				updatedAt: t,
				status: 'accepted',
				acceptedBy: by,
				acceptedAt: t,
			};
			equal(written, expected, 'updateInvitation: the record as written');
			equal(
				await store.findInvitation(record.id),
				expected,
				'updateInvitation: findInvitation reads the write',
			);
			equal(
				await store.findInvitationByCodeHash(record.codeHash),
				expected,
				'updateInvitation: the code hash still finds it',
			);
		},
	},
	{
		id: 'invitations.update.fields',
		group,
		name: 'updateInvitation replaces codeHash, expiresAt and locale whole, and a null locale erases it',
		async run({ store }) {
			const record = invitation({ locale: 'fr' });
			await store.insertInvitation(record);
			const codeHash = 'c'.repeat(64);
			const expiresAt = at('2028-01-01T00:00:00.000Z');

			await store.updateInvitation(record.id, 0, {
				updatedAt: t,
				codeHash,
				expiresAt,
				locale: null,
			});

			equal(
				await store.findInvitation(record.id),
				{
					...record,
					version: 1,
					updatedAt: t,
					codeHash,
					expiresAt,
					locale: null,
				},
				'updateInvitation: the new code hash, expiry and locale',
			);
			isNull(
				await store.findInvitationByCodeHash(record.codeHash),
				'updateInvitation: the old code hash finds nothing',
			);
		},
	},
	{
		id: 'invitations.update.actors',
		group,
		name: 'updateInvitation stores revokedBy and resentBy, a record without them reads as absent or null, and null erases a resender',
		async run({ store }) {
			const record = invitation();
			await store.insertInvitation(record);
			const resender = mintId();
			const revoker = mintId();

			const resent = await store.updateInvitation(record.id, 0, {
				updatedAt: t,
				resentBy: resender,
			});
			equal(
				resent?.resentBy,
				resender,
				'updateInvitation: resentBy is stored and answered',
			);
			equal(
				resent?.revokedBy ?? null,
				null,
				'updateInvitation: revokedBy stays null until it is written',
			);

			const revoked = await store.updateInvitation(record.id, 1, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
				revokedBy: revoker,
				resentBy: null,
			});
			equal(revoked?.revokedBy, revoker, 'updateInvitation: revokedBy');
			equal(revoked?.resentBy, null, 'updateInvitation: null erases resentBy');
			const read = await store.findInvitation(record.id);
			equal(read?.revokedBy, revoker, 'findInvitation reads revokedBy');
			equal(read?.resentBy, null, 'findInvitation reads resentBy as null');
		},
	},
	{
		id: 'invitations.update.absent',
		group,
		name: 'updateInvitation answers null, writing nothing, for an id that is not stored',
		async run({ store }) {
			isNull(
				await store.updateInvitation(mintId(), 0, {
					updatedAt: t,
					status: 'revoked',
					revokedAt: t,
				}),
				'updateInvitation: an absent invitation is null, not undefined and not a throw',
			);
		},
	},
	{
		id: 'invitations.update.version',
		group,
		name: 'updateInvitation throws StoreConflict on a version that moved, writing nothing',
		async run({ store }) {
			const record = invitation();
			await store.insertInvitation(record);
			await store.updateInvitation(record.id, 0, {
				updatedAt: t,
				name: 'first',
			});

			const error = await rejects(
				store.updateInvitation(record.id, 0, { updatedAt: t, name: 'stale' }),
				'updateInvitation with a stale version should reject',
			);
			isOurs(
				error,
				StoreConflict,
				'StoreConflict',
				'updateInvitation under a moved version',
			);
			equal(
				error.on,
				'version',
				'updateInvitation: the conflict is on the version',
			);
			equal(
				(await store.findInvitation(record.id))?.name,
				'first',
				'a refused update should have changed nothing',
			);
			equal(
				(await store.findInvitation(record.id))?.version,
				1,
				'a refused update should not move the version',
			);
		},
	},
	{
		id: 'invitations.update.concurrent',
		group,
		name: 'updateInvitation: of 20 concurrent claims on one version exactly one wins and the others throw StoreConflict',
		async run({ store }) {
			const record = invitation();
			await store.insertInvitation(record);

			const settled = await Promise.allSettled(
				Array.from({ length: 20 }, () =>
					store.updateInvitation(record.id, 0, {
						updatedAt: t,
						status: 'accepted',
						acceptedBy: mintId(),
						acceptedAt: t,
					}),
				),
			);

			equal(
				settled.filter((result) => result.status === 'fulfilled').length,
				1,
				'updateInvitation: exactly one of twenty concurrent claims should have won',
			);
			const losers = settled.filter((result) => result.status === 'rejected');
			for (const loser of losers) {
				isOurs(loser.reason, StoreConflict, 'StoreConflict', 'a losing claim');
			}
			equal(
				losers.length,
				19,
				'updateInvitation: the other nineteen should have thrown',
			);
			equal(
				(await store.findInvitation(record.id))?.version,
				1,
				'updateInvitation: one write, one version',
			);
		},
	},
	{
		id: 'invitations.update.release',
		group,
		name: 'updateInvitation can release a claim to pending, but throws StoreConflict when another pending invitation holds the address',
		async run({ store }) {
			const record = invitation({ email: 'ada@example.com' });
			await store.insertInvitation(record);
			await store.updateInvitation(record.id, 0, {
				updatedAt: t,
				status: 'accepted',
				acceptedBy: mintId(),
				acceptedAt: t,
			});

			const released = await store.updateInvitation(record.id, 1, {
				updatedAt: t,
				status: 'pending',
				acceptedBy: null,
				acceptedAt: null,
			});
			equal(
				released?.status,
				'pending',
				'updateInvitation: a claim is released to pending',
			);
			equal(
				released?.acceptedBy,
				null,
				'updateInvitation: and its acceptor is cleared',
			);

			// Claim again, then another pending invitation takes the address.
			await store.updateInvitation(record.id, 2, {
				updatedAt: t,
				status: 'accepted',
				acceptedBy: mintId(),
				acceptedAt: t,
			});
			equal(
				await store.insertInvitation(invitation({ email: 'ada@example.com' })),
				true,
				'insertInvitation: the claimed invitation no longer holds the address',
			);
			const error = await rejects(
				store.updateInvitation(record.id, 3, {
					updatedAt: t,
					status: 'pending',
				}),
				'releasing onto a held address should reject',
			);
			isOurs(
				error,
				StoreConflict,
				'StoreConflict',
				'a release onto a held address',
			);
			equal(
				error.on,
				'pending',
				'the conflict is on the pending slot, not the version',
			);
			equal(error.code, 'INVITATION_PENDING', 'the conflict code');
			equal(
				(await store.findInvitation(record.id))?.status,
				'accepted',
				'a refused release should have changed nothing',
			);
		},
	},
];
