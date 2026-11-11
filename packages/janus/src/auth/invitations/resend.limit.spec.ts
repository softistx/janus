import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationLimitError } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.resend', () => {
	it('refuses to revive a lapsed invitation when the scope is at its limit', async () => {
		const { auth, store, clock } = setup({ maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		// The lapsed one no longer counts: room for another, which fills the scope.
		await auth.invitations.issue(invite('b@example.com'));
		const before = await store.findInvitation(old.invitation.id);

		const error = await rejection(
			auth.invitations.resend({ id: old.invitation.id, scope: 'org-1' }),
		);

		expect(error).toBeInstanceOf(InvitationLimitError);
		expect((error as InvitationLimitError).code).toBe('INVITATION_LIMIT');
		expect(await store.findInvitation(old.invitation.id)).toEqual(before);
	});

	it('puts a revived invitation back to lapsed when a competing one took the last place', async () => {
		const real = createMemoryInvitations();
		let competing: (() => Promise<void>) | null = null;
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				const written = await real.updateInvitation(id, version, patch);
				if (competing !== null && patch.codeHash !== undefined) {
					const run = competing;
					competing = null;
					await run();
				}
				return written;
			},
		};
		const { auth, clock } = setup({ store, maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		const before = await store.findInvitation(old.invitation.id);
		// Right after the revive write, another pending invitation takes a place.
		competing = async () => {
			await real.insertInvitation({
				...(before as NonNullable<typeof before>),
				id: mintId(clock.now().getTime()),
				email: 'b@example.com',
				codeHash: 'competing',
				version: 0,
				updatedAt: clock.now(),
				expiresAt: new Date(clock.now().getTime() + 7 * DAY),
			});
		};

		const error = await rejection(
			auth.invitations.resend({ id: old.invitation.id, scope: 'org-1' }),
		);

		expect(error).toBeInstanceOf(InvitationLimitError);
		const after = await store.findInvitation(old.invitation.id);
		expect(after?.codeHash).toBe(before?.codeHash);
		expect(after?.expiresAt).toEqual(before?.expiresAt);
	});

	it('puts resentBy back too when a revival is undone', async () => {
		const real = createMemoryInvitations();
		let competing: (() => Promise<void>) | null = null;
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				const written = await real.updateInvitation(id, version, patch);
				if (competing !== null && patch.codeHash !== undefined) {
					const run = competing;
					competing = null;
					await run();
				}
				return written;
			},
		};
		const { auth, clock } = setup({ store, maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		const first = mintId();
		await auth.invitations.resend({
			id: old.invitation.id,
			scope: 'org-1',
			by: first,
		});
		clock.advance(30 * DAY);
		const before = await store.findInvitation(old.invitation.id);
		competing = async () => {
			await real.insertInvitation({
				...(before as NonNullable<typeof before>),
				id: mintId(clock.now().getTime()),
				email: 'b@example.com',
				codeHash: 'competing',
				version: 0,
				updatedAt: clock.now(),
				expiresAt: new Date(clock.now().getTime() + 7 * DAY),
			});
		};

		const error = await rejection(
			auth.invitations.resend({
				id: old.invitation.id,
				scope: 'org-1',
				by: mintId(),
			}),
		);

		expect(error).toBeInstanceOf(InvitationLimitError);
		const after = await store.findInvitation(old.invitation.id);
		expect(after?.resentBy).toBe(first);
	});

	it('revives a lapsed invitation when the scope has room, and resends a live one at the limit', async () => {
		const { auth, clock } = setup({ maxPending: 1 });
		const lapsed = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		const revived = await auth.invitations.resend({
			id: lapsed.invitation.id,
			scope: 'org-1',
		});
		expect((await auth.invitations.preview(revived.code)).id).toBe(
			lapsed.invitation.id,
		);

		// Now live and alone at the limit: a resend takes no new place.
		const again = await auth.invitations.resend({
			id: lapsed.invitation.id,
			scope: 'org-1',
		});
		expect(again.invitation.id).toBe(lapsed.invitation.id);
	});

	it('does not revert a revival another resend made meanwhile', async () => {
		const real = createMemoryInvitations();
		let interfere: (() => Promise<void>) | null = null;
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				if (interfere !== null && patch.codeHash !== undefined) {
					const run = interfere;
					interfere = null;
					await run();
				}
				return real.updateInvitation(id, version, patch);
			},
		};
		const { auth, clock } = setup({ store, maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		const lapsed = await store.findInvitation(old.invitation.id);
		const live = new Date(clock.now().getTime() + 7 * DAY);
		// Before this resend writes, another one revives the invitation (the
		// version moves, so this one reads it again, live) and another pending
		// invitation takes a place.
		interfere = async () => {
			const held = lapsed as NonNullable<typeof lapsed>;
			await real.updateInvitation(held.id, held.version, {
				updatedAt: clock.now(),
				codeHash: 'concurrent',
				expiresAt: live,
			});
			await real.insertInvitation({
				...held,
				id: mintId(clock.now().getTime()),
				email: 'b@example.com',
				codeHash: 'competing',
				version: 0,
				updatedAt: clock.now(),
				expiresAt: live,
			});
		};

		const sent = await auth.invitations.resend({
			id: old.invitation.id,
			scope: 'org-1',
		});

		// It found the invitation live: no revert, no refusal; its own code stands.
		const stored = await store.findInvitation(old.invitation.id);
		expect(stored?.codeHash).toBe(hashSecret(sent.code));
	});
});
