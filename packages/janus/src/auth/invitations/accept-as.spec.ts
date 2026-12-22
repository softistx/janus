import { describe, expect, it } from 'bun:test';
import { password, signUpProved } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { createMemoryInvitations } from '../port/memory';
import { DAY, invite, setup } from './invitations.fixtures';

type Fixture = ReturnType<typeof setup>;

/** A signed-up user whose e-mail is proved. */
const member = async ({ auth }: Fixture, email: string) =>
	(await signUpProved(auth, { email, name: 'Grace', password })).user;

/** A user, the invitation sent to their address, and the two of them. */
async function invitedMember(options?: Parameters<typeof setup>[0]) {
	const fixture = setup(options);
	const user = await member(fixture, 'a@example.com');
	const issued = await fixture.auth.invitations.issue(invite('a@example.com'));
	return { ...fixture, user, issued };
}

const codeOf = (error: unknown) => (error as { code?: string }).code;
const reasonOf = (error: unknown) => (error as { reason?: string }).reason;

describe('invitations.acceptAs', () => {
	it('accepts for the signed-in user, tells the application, and touches nothing of theirs', async () => {
		const joined: unknown[] = [];
		const { auth, store, events, user, issued } = await invitedMember({
			onAccepted: async (input) => {
				joined.push([input.user, input.invitation.acceptedBy]);
			},
		});

		const result = await auth.invitations.acceptAs({
			code: issued.code,
			user,
		});

		expect(result.user.id).toBe(user.id);
		expect(result.invitation.status).toBe('accepted');
		expect(result.invitation.acceptedBy).toBe(user.id);
		expect('token' in result).toBe(false);
		expect(joined).toEqual([[{ id: user.id, type: user.type }, user.id]]);
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'accepted',
		);
		expect(events.at(-1)?.type).toBe('invitation.accepted');
		expect(
			(await auth.signIn({ email: 'a@example.com', password })).status,
		).toBe('signedIn');
	});

	it('takes a user id, and matches the address whatever its case', async () => {
		const fixture = setup();
		const user = await member(fixture, 'Grace@Example.com');
		const issued = await fixture.auth.invitations.issue(
			invite('grace@EXAMPLE.com'),
		);

		const result = await fixture.auth.invitations.acceptAs({
			code: issued.code,
			user: user.id,
		});

		expect(result.invitation.acceptedBy).toBe(user.id);
	});

	it('lets exactly one of concurrent claims win', async () => {
		let joins = 0;
		const { auth, user, issued } = await invitedMember({
			onAccepted: async () => {
				joins += 1;
			},
		});
		const input = { code: issued.code, user };

		const settled = await Promise.allSettled([
			auth.invitations.acceptAs(input),
			auth.invitations.acceptAs(input),
			auth.invitations.accept({ code: issued.code }),
		]);

		expect(settled.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
		expect(
			settled.flatMap((one) =>
				one.status === 'rejected' ? [codeOf(one.reason)] : [],
			),
		).toEqual(['INVITATION_INVALID', 'INVITATION_INVALID']);
		expect(joins).toBe(1);
	});

	it('refuses another user than the invited one, and writes nothing', async () => {
		const fixture = setup();
		await member(fixture, 'a@example.com');
		const other = await member(fixture, 'b@example.com');
		const issued = await fixture.auth.invitations.issue(
			invite('a@example.com'),
		);

		for (const user of [other, 'not-an-id']) {
			const error = await rejection(
				fixture.auth.invitations.acceptAs({ code: issued.code, user }),
			);
			expect(codeOf(error)).toBe('INVITATION_REFUSED');
		}
		const stored = await fixture.store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.version).toBe(0);
	});

	it('refuses an unverified address', async () => {
		const { auth, store } = setup();
		const { user } = await auth.signUp({
			email: 'a@example.com',
			name: 'Grace',
			password,
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);

		expect(codeOf(error)).toBe('INVITATION_REFUSED');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('answers a deactivated user as a spent code', async () => {
		const { auth, user, issued } = await invitedMember();
		await auth.setActive(user, false);

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);

		expect(codeOf(error)).toBe('INVITATION_INVALID');
		expect(reasonOf(error)).toBe('unknown');
	});

	it('says why a code names no pending invitation', async () => {
		const fixture = await invitedMember();
		const { auth, user, issued, clock } = fixture;
		const why = async (code: string) => {
			const error = await rejection(auth.invitations.acceptAs({ code, user }));
			expect(codeOf(error)).toBe('INVITATION_INVALID');
			return reasonOf(error);
		};

		expect(await why('nonsense')).toBe('unknown');
		await auth.invitations.acceptAs({ code: issued.code, user });
		expect(await why(issued.code)).toBe('accepted');
		const revoked = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({
			id: revoked.invitation.id,
			scope: 'org-1',
		});
		expect(await why(revoked.code)).toBe('revoked');
		const lapsed = await auth.invitations.issue(
			invite('a@example.com', 'org-2'),
		);
		clock.advance(8 * DAY);
		expect(await why(lapsed.code)).toBe('expired');
	});

	it('refuses a code replaced while the application was deciding', async () => {
		let replace: () => Promise<unknown> = async () => {};
		const { auth, store, user, issued } = await invitedMember({
			beforeAccept: async () => {
				await replace();
				return true;
			},
		});
		replace = () =>
			auth.invitations.resend({ id: issued.invitation.id, scope: 'org-1' });

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);

		expect(codeOf(error)).toBe('INVITATION_INVALID');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('asks beforeAccept, with the user, before anything is written', async () => {
		const asked: unknown[] = [];
		const { auth, store, user, issued } = await invitedMember({
			beforeAccept: async (input) => {
				asked.push(input.user);
				return false;
			},
		});

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);

		expect(codeOf(error)).toBe('INVITATION_REFUSED');
		expect(asked).toEqual([{ id: user.id, type: user.type }]);
		expect((await store.findInvitation(issued.invitation.id))?.version).toBe(0);
	});

	it('gives the claim back when onAccepted throws, so it can be taken again', async () => {
		let calls = 0;
		const { auth, store, events, user, issued } = await invitedMember({
			onAccepted: async () => {
				calls += 1;
				if (calls === 1) throw new Error('scope is full');
			},
		});

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);

		expect((error as Error).message).toBe('scope is full');
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.acceptedBy).toBeNull();
		expect(stored?.acceptedAt).toBeNull();
		expect(events.map((event) => event.type)).not.toContain(
			'invitation.accepted',
		);
		await auth.invitations.acceptAs({ code: issued.code, user });
		expect(calls).toBe(2);
	});

	it('releases only under its own claim: a record written since is left alone', async () => {
		const store = createMemoryInvitations();
		const { auth, user, issued } = await invitedMember({
			store,
			// Somebody else's write lands between the claim and the failure.
			onAccepted: async ({ invitation }) => {
				const held = await store.findInvitation(invitation.id);
				if (held === null) throw new Error('no record');
				await store.updateInvitation(held.id, held.version, {
					updatedAt: held.updatedAt,
				});
				throw new Error('join failed');
			},
		});
		const warnings: unknown[] = [];
		const listen = (warning: Error) => warnings.push(warning);
		process.on('warning', listen);

		const error = await rejection(
			auth.invitations.acceptAs({ code: issued.code, user }),
		);
		await new Promise((resolve) => setImmediate(resolve));
		process.off('warning', listen);

		expect((error as Error).message).toBe('join failed');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'accepted',
		);
		expect(warnings).toHaveLength(1);
	});
});
