import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const t = new Date('2026-03-01T00:00:00.000Z');

export const invitationActorCases: readonly InvitationCase[] = [
	{
		id: 'invitations.update.actors',
		group,
		name: 'updateInvitation stores revokedBy and resentBy, a record without them reads as absent or null, and null erases a resender',
		async run({ store }) {
			// A record written before the fields existed: the keys are absent.
			const { revokedBy: _r, resentBy: _s, ...bare } = invitation();
			await store.insertInvitation(bare);
			const found = await store.findInvitation(bare.id);
			equal(
				found?.revokedBy ?? null,
				null,
				'findInvitation: a record without revokedBy reads as absent or null',
			);
			equal(
				found?.resentBy ?? null,
				null,
				'findInvitation: a record without resentBy reads as absent or null',
			);
			const resender = mintId();
			const revoker = mintId();

			const resent = await store.updateInvitation(bare.id, 0, {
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

			const revoked = await store.updateInvitation(bare.id, 1, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
				revokedBy: revoker,
				resentBy: null,
			});
			equal(revoked?.revokedBy, revoker, 'updateInvitation: revokedBy');
			equal(revoked?.resentBy, null, 'updateInvitation: null erases resentBy');
			const read = await store.findInvitation(bare.id);
			equal(read?.revokedBy, revoker, 'findInvitation reads revokedBy');
			equal(read?.resentBy, null, 'findInvitation reads resentBy as null');
		},
	},
];
