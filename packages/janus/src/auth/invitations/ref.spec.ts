import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
import { invite, inviter, setup } from './invitations.fixtures';

const issueWith = (email: string, ref?: string | null, role = 'member') => ({
	...invite(email),
	role,
	...(ref === undefined ? {} : { ref }),
});

describe('invitations: ref', () => {
	it('keeps the ref on the record, answers it, and keeps it through resend and revoke', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(
			issueWith('a@example.com', 'person-1'),
		);
		const plain = await auth.invitations.issue(issueWith('b@example.com'));

		expect(issued.invitation.ref).toBe('person-1');
		expect(plain.invitation.ref).toBeNull();
		const again = await auth.invitations.resend({
			id: issued.invitation.id,
			scope: 'org-1',
		});
		expect(again.invitation.ref).toBe('person-1');
		const revoked = await auth.invitations.revoke({
			id: issued.invitation.id,
			scope: 'org-1',
		});
		expect(revoked.ref).toBe('person-1');
		const listed = await auth.invitations.list('org-1');
		expect(listed.items.map((item) => item.ref).sort()).toEqual([
			null,
			'person-1',
		]);
	});

	it('refuses a ref that is empty, over 100 characters or not a string', async () => {
		const { auth } = setup();
		for (const ref of ['', 'x'.repeat(101), 5 as unknown as string]) {
			const error = await rejection(
				auth.invitations.issue(issueWith('a@example.com', ref)),
			);
			expect(error).toBeInstanceOf(InvitationInvalidError);
			expect((error as InvitationInvalidError).field).toBe('ref');
		}
		const ok = await auth.invitations.issue(
			issueWith('a@example.com', 'x'.repeat(100)),
		);
		expect(ok.invitation.ref).toHaveLength(100);
	});

	it('lists by ref, role and status, newest first, and pages in that order', async () => {
		const { auth, clock } = setup();
		const emails = ['a', 'b', 'c', 'd'].map((n) => `${n}@example.com`);
		const refs = ['r1', 'r2', 'r1', 'r1'];
		const roles = ['admin', 'member', 'member', 'member'];
		for (const [i, email] of emails.entries()) {
			await auth.invitations.issue(
				issueWith(email, refs[i] as string, roles[i] as string),
			);
			clock.advance(1_000);
		}
		await auth.invitations.revoke({
			id: (await auth.invitations.list('org-1')).items[3]?.id as string,
			scope: 'org-1',
		});

		const email = (page: { items: readonly { email: string }[] }) =>
			page.items.map((item) => item.email);
		expect(
			email(await auth.invitations.list('org-1', { order: 'desc' })),
		).toEqual([...emails].reverse());
		expect(email(await auth.invitations.list('org-1', { ref: 'r1' }))).toEqual(
			['a', 'c', 'd'].map((n) => `${n}@example.com`),
		);
		expect(
			email(
				await auth.invitations.list('org-1', {
					ref: 'r1',
					role: 'member',
					order: 'desc',
				}),
			),
		).toEqual(['d@example.com', 'c@example.com']);
		expect(
			email(
				await auth.invitations.list('org-1', {
					ref: 'r1',
					status: 'pending',
					order: 'desc',
				}),
			),
		).toEqual(['c@example.com', 'a@example.com']);

		const first = await auth.invitations.list('org-1', {
			order: 'desc',
			limit: 3,
		});
		const second = await auth.invitations.list('org-1', {
			order: 'desc',
			limit: 3,
			after: first.nextCursor,
		});
		expect(email(first)).toEqual([
			'd@example.com',
			'c@example.com',
			'b@example.com',
		]);
		expect(email(second)).toEqual(['a@example.com']);
		expect(second.nextCursor).toBeNull();
	});

	it('refuses an order that is neither asc nor desc', async () => {
		const { auth } = setup();
		const error = await rejection(
			auth.invitations.list('org-1', { order: 'up' as 'asc' }),
		);
		expect(error).toBeInstanceOf(TypeError);
	});

	it('counts a scope’s invitations by the same filters, with no page limit', async () => {
		const { auth } = setup();
		await auth.invitations.issue(issueWith('a@example.com', 'r1'));
		await auth.invitations.issue(issueWith('b@example.com', 'r1', 'admin'));
		const c = await auth.invitations.issue(issueWith('c@example.com', 'r2'));
		await auth.invitations.revoke({ id: c.invitation.id, scope: 'org-1' });
		await auth.invitations.issue(invite('z@example.com', 'org-2'));

		expect(await auth.invitations.count('org-1')).toBe(3);
		expect(await auth.invitations.count('org-1', { status: 'pending' })).toBe(
			2,
		);
		expect(await auth.invitations.count('org-1', { status: 'revoked' })).toBe(
			1,
		);
		expect(await auth.invitations.count('org-1', { ref: 'r1' })).toBe(2);
		expect(
			await auth.invitations.count('org-1', { ref: 'r1', role: 'admin' }),
		).toBe(1);
		expect(await auth.invitations.count('none')).toBe(0);
		expect(inviter).toBeDefined();
	});

	it('counts by paging when the store has no count of its own', async () => {
		const { createMemoryInvitations } = await import('../port/memory');
		const inner = createMemoryInvitations();
		const { countScopeInvitations: _omit, ...store } = inner;
		const { auth } = setup({ store });
		await auth.invitations.issue(issueWith('a@example.com', 'r1'));
		await auth.invitations.issue(issueWith('b@example.com', 'r2'));
		expect(await auth.invitations.count('org-1', { ref: 'r1' })).toBe(1);
		expect(await auth.invitations.count('org-1')).toBe(2);
	});
});
