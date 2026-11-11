import { describe, expect, it } from 'bun:test';
import { invite } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

describe('invitations.preview: the user type', () => {
	it('answers the type, and asks for a password only for a type that has one', async () => {
		const { auth } = setupTypes();
		const staff = await auth.invitations.issue({
			...invite('a@example.com'),
			type: 'staff',
		});
		const guardian = await auth.invitations.issue({
			...invite('b@example.com'),
			type: 'guardian',
		});

		const forStaff = await auth.invitations.preview(staff.code);
		const forGuardian = await auth.invitations.preview(guardian.code);

		expect(forStaff.type).toBe('staff');
		expect(forStaff.needsPassword).toBe(true);
		expect(forGuardian.type).toBe('guardian');
		expect(forGuardian.needsPassword).toBe(false);
	});
});
