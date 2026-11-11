import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory';
import { invite } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

/** A store that forgets the type of what it keeps, as one written before the field existed. */
function legacyStore() {
	const store = createMemoryInvitations();
	return {
		...store,
		insertInvitation: (record: Parameters<typeof store.insertInvitation>[0]) =>
			store.insertInvitation({ ...record, type: null }),
	};
}

describe('invitations: a stored invitation with no type, or one no longer configured', () => {
	it('reads a null type as the first type listed, previews and accepts it as that type', async () => {
		const store = legacyStore();
		const { auth, created } = setupTypes({ store, types: ['staff'] });
		const issued = await auth.invitations.issue({
			...invite('a@example.com'),
			type: 'staff',
		});

		expect((await store.findInvitation(issued.invitation.id))?.type).toBeNull();
		expect((await auth.invitations.list('org-1')).items[0]?.type).toBe('staff');
		const preview = await auth.invitations.preview(issued.code);
		const accepted = await auth.invitations.accept({
			code: issued.code,
			password: 'a password of my own',
		});

		expect(preview.type).toBe('staff');
		expect(accepted.status).toBe('signedIn');
		expect(accepted.invitation.type).toBe('staff');
		expect(created).toEqual(['staff']);
	});

	it('refuses to preview or accept a stored type that is no longer configured, and still lists it', async () => {
		const store = createMemoryInvitations();
		const { auth: both } = setupTypes({ store });
		const issued = await both.invitations.issue({
			...invite('a@example.com'),
			type: 'guardian',
		});
		const { auth: staffOnly } = setupTypes({ store, types: ['staff'] });

		const previewed = await rejection(
			staffOnly.invitations.preview(issued.code),
		);
		const accepted = await rejection(
			staffOnly.invitations.accept({
				code: issued.code,
				password: 'p'.repeat(12),
			}),
		);
		const listed = await staffOnly.invitations.list('org-1');

		expect(previewed).toBeInstanceOf(InvitationInvalidError);
		expect(accepted).toBeInstanceOf(InvitationInvalidError);
		expect(listed.items.map((item) => item.type)).toEqual(['guardian']);
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});
});
