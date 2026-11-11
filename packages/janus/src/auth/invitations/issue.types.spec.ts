import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { invite, setup } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

describe('invitations.issue: the user type', () => {
	it('keeps the type on the invitation and through resend, revoke and list', async () => {
		const { auth } = setupTypes();
		const issued = await auth.invitations.issue({
			...invite('a@example.com'),
			type: 'guardian',
		});
		const staff = await auth.invitations.issue({
			...invite('b@example.com'),
			type: 'staff',
		});

		expect(issued.invitation.type).toBe('guardian');
		const again = await auth.invitations.resend({
			id: issued.invitation.id,
			scope: 'org-1',
		});
		expect(again.invitation.type).toBe('guardian');
		const revoked = await auth.invitations.revoke({
			id: issued.invitation.id,
			scope: 'org-1',
		});
		expect(revoked.type).toBe('guardian');
		const listed = await auth.invitations.list('org-1');
		expect(listed.items.map((item) => item.type).sort()).toEqual([
			'guardian',
			'staff',
		]);
		expect(staff.invitation.type).toBe('staff');
	});

	it('refuses an absent or unlisted type when several are listed, on the field type', async () => {
		const { auth } = setupTypes();
		for (const type of [undefined, 'nurse', '', 3 as unknown as string]) {
			const error = await rejection(
				auth.invitations.issue({
					...invite('a@example.com'),
					...(type === undefined ? {} : { type }),
				} as never),
			);
			expect(error).toBeInstanceOf(InvitationInvalidError);
			expect((error as InvitationInvalidError).field).toBe('type');
			expect((error as Error).message).toBe(
				'invitations.issue: type must be one of "staff", "guardian"',
			);
		}
		expect((await auth.invitations.list('org-1')).items).toHaveLength(0);
	});

	it('refuses a type that is listed by no configuration, and takes the one type of a single-type instance without being told', async () => {
		const { auth: single } = setup();

		const plain = await single.invitations.issue(invite('a@example.com'));
		const named = await single.invitations.issue({
			...invite('b@example.com'),
			type: 'user',
		});
		const error = await rejection(
			single.invitations.issue({ ...invite('c@example.com'), type: 'staff' }),
		);

		expect(plain.invitation.type).toBe('user');
		expect(named.invitation.type).toBe('user');
		expect((error as InvitationInvalidError).field).toBe('type');
	});

	it('lets one pending invitation hold an address across types: the newer takes the place', async () => {
		const { auth } = setupTypes();
		const first = await auth.invitations.issue({
			...invite('a@example.com'),
			type: 'staff',
		});

		const second = await auth.invitations.issue({
			...invite('a@example.com'),
			type: 'guardian',
		});

		const pending = await auth.invitations.list('org-1', {
			status: 'pending',
		});
		expect(pending.items.map((item) => item.id)).toEqual([
			second.invitation.id,
		]);
		const revoked = await auth.invitations.list('org-1', { status: 'revoked' });
		expect(revoked.items.map((item) => item.id)).toEqual([first.invitation.id]);
	});

	it('throws a TypeError when a store drops the type and several are listed, and not with one', async () => {
		const dropping = (): InvitationStore => {
			const store = createMemoryInvitations();
			return {
				...store,
				insertInvitation: (record) => {
					const { type: _type, ...rest } = record;
					return store.insertInvitation(rest);
				},
			};
		};
		const { auth } = setupTypes({ store: dropping() });
		const { auth: single } = setup({ store: dropping() });

		const error = await rejection(
			auth.invitations.issue({ ...invite('a@example.com'), type: 'guardian' }),
		);
		const ok = await single.invitations.issue(invite('a@example.com'));

		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('did not keep');
		expect((error as Error).message).not.toContain('guardian');
		expect(ok.invitation.type).toBe('user');
	});

	it('throws the same TypeError, naming no type, when the store answers null for the record it just kept', async () => {
		const forgetful: InvitationStore = {
			...createMemoryInvitations(),
			findInvitation: async () => null,
		};
		const { auth } = setupTypes({ store: forgetful });

		const error = await rejection(
			auth.invitations.issue({ ...invite('a@example.com'), type: 'staff' }),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('did not keep');
		expect((error as Error).message).not.toContain('staff');
	});
});
