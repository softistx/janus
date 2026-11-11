import { describe, expect, it } from 'bun:test';
import { mintId } from '../../ids/id';
import { invite, setup } from './invitations.fixtures';

describe('invitations: who revoked and who resent', () => {
	it('records the revoker, answers it and tells the listener', async () => {
		const { auth, store, events } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const by = mintId();

		const revoked = await auth.invitations.revoke({
			id: issued.invitation.id,
			scope: 'org-1',
			by,
		});

		expect(revoked.revokedBy).toBe(by);
		expect(revoked.resentBy).toBeNull();
		expect((await store.findInvitation(revoked.id))?.revokedBy).toBe(by);
		expect(events.at(-1)).toMatchObject({ type: 'invitation.revoked', by });
	});

	it('records the last resender, and a resend naming nobody resets it', async () => {
		const { auth, store, events } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const first = mintId();
		const second = mintId();
		const input = { id: issued.invitation.id, scope: 'org-1' };

		const one = await auth.invitations.resend({ ...input, by: first });
		expect(one.invitation.resentBy).toBe(first);
		expect(events.at(-1)).toMatchObject({
			type: 'invitation.resent',
			by: first,
		});

		const two = await auth.invitations.resend({ ...input, by: second });
		expect(two.invitation.resentBy).toBe(second);
		expect((await store.findInvitation(input.id))?.resentBy).toBe(second);

		const three = await auth.invitations.resend(input);
		expect(three.invitation.resentBy).toBeNull();
		expect(events.at(-1)).not.toHaveProperty('by');
	});

	it('answers null for both when no one is named, and keeps resentBy through a revoke', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		expect(issued.invitation.revokedBy).toBeNull();
		expect(issued.invitation.resentBy).toBeNull();

		const by = mintId();
		const input = { id: issued.invitation.id, scope: 'org-1' };
		await auth.invitations.resend({ ...input, by });
		const revoked = await auth.invitations.revoke(input);

		expect(revoked.revokedBy).toBeNull();
		expect(revoked.resentBy).toBe(by);
	});
});
