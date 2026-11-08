import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	InvitationLimitError,
	StoreConflict,
} from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import { DAY, invite, inviter, setup } from './invitations.fixtures';

describe('invitations.issue', () => {
	it('stores an invitation and answers its code once, as a hash in the store', async () => {
		const { auth, store, clock } = setup();

		const { invitation, code } = await auth.invitations.issue({
			...invite('  Grace@Example.com '),
			locale: 'fr',
		});

		expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(isId(invitation.id)).toBe(true);
		expect(invitation).toEqual({
			id: invitation.id,
			scope: 'org-1',
			email: 'grace@example.com',
			name: 'Grace',
			role: 'member',
			locale: 'fr',
			invitedBy: inviter,
			status: 'pending',
			createdAt: clock.now(),
			updatedAt: clock.now(),
			expiresAt: new Date(clock.now().getTime() + 7 * DAY),
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
		});
		const stored = await store.findInvitation(invitation.id);
		expect(stored?.codeHash).toBe(hashSecret(code));
		expect(JSON.stringify(stored)).not.toContain(code);
	});

	it('keeps no locale as null', async () => {
		const { auth } = setup();

		const { invitation } = await auth.invitations.issue(
			invite('a@example.com'),
		);

		expect(invitation.locale).toBeNull();
	});

	it('revokes the pending invitation of the same address and makes a new one', async () => {
		const { auth, store, events } = setup();
		const first = await auth.invitations.issue(invite('a@example.com'));

		const second = await auth.invitations.issue(invite('A@example.com'));

		expect(second.invitation.id).not.toBe(first.invitation.id);
		expect(second.code).not.toBe(first.code);
		expect((await store.findInvitation(first.invitation.id))?.status).toBe(
			'revoked',
		);
		expect((await auth.invitations.list('org-1')).items).toHaveLength(2);
		expect(events.map((event) => event.type)).toEqual([
			'invitation.issued',
			'invitation.revoked',
			'invitation.issued',
		]);
		expect(events[1]?.invitationId).toBe(first.invitation.id);
	});

	it('revokes a pending invitation that has lapsed too', async () => {
		const { auth, store, clock } = setup();
		const first = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(8 * DAY);

		const second = await auth.invitations.issue(invite('a@example.com'));

		const lapsed = await store.findInvitation(first.invitation.id);
		expect(lapsed?.status).toBe('revoked');
		expect(lapsed?.revokedAt).toEqual(clock.now());
		expect(second.invitation.status).toBe('pending');
		expect(
			(await auth.invitations.list('org-1', { status: 'pending' })).items,
		).toHaveLength(1);
	});

	it('does not touch the invitation of the same address in another scope, or another address', async () => {
		const { auth } = setup();
		await auth.invitations.issue(invite('a@example.com', 'org-1'));
		await auth.invitations.issue(invite('a@example.com', 'org-2'));
		await auth.invitations.issue(invite('b@example.com', 'org-1'));

		expect(
			(await auth.invitations.list('org-1', { status: 'pending' })).items,
		).toHaveLength(2);
		expect(
			(await auth.invitations.list('org-2', { status: 'pending' })).items,
		).toHaveLength(1);
	});

	it('answers INVITATION_PENDING when the place is refused and nobody holds it', async () => {
		const store: InvitationStore = {
			...createMemoryInvitations(),
			insertInvitation: async () => false,
		};
		const { auth } = setup({ store });

		const error = await rejection(
			auth.invitations.issue(invite('a@example.com')),
		);

		expect(error).toBeInstanceOf(StoreConflict);
		expect((error as StoreConflict).code).toBe('INVITATION_PENDING');
	});

	describe('inputs', () => {
		const cases: [string, Record<string, unknown>, string][] = [
			['scope', { scope: '' }, 'scope'],
			['scope', { scope: 3 }, 'scope'],
			['email', { email: 'nobody' }, 'email'],
			['email', { email: 'a@b@c' }, 'email'],
			['email', { email: '@example.com' }, 'email'],
			['email', { email: 'a@' }, 'email'],
			['email', { email: undefined }, 'email'],
			['name', { name: '   ' }, 'name'],
			['name', { name: 'x'.repeat(101) }, 'name'],
			['role', { role: '' }, 'role'],
			['locale', { locale: '' }, 'locale'],
			['locale', { locale: 4 }, 'locale'],
			['invitedBy', { invitedBy: 'nobody' }, 'invitedBy'],
			['invitedBy', { invitedBy: undefined }, 'invitedBy'],
			['scope', { scope: 'a\u0000b' }, 'scope'],
		];

		it.each(cases)(
			'refuses a bad %s with INVITATION_INVALID and writes nothing',
			async (_name, patch, field) => {
				const { auth, store } = setup();

				const error = await rejection(
					auth.invitations.issue({
						...invite('a@example.com'),
						...patch,
					} as never),
				);

				expect(error).toBeInstanceOf(InvitationInvalidError);
				expect((error as InvitationInvalidError).code).toBe(
					'INVITATION_INVALID',
				);
				expect((error as InvitationInvalidError).field).toBe(field as never);
				expect(
					(
						await store.listScopeInvitations('org-1', {
							status: null,
							first: 10,
							after: null,
						})
					).items,
				).toEqual([]);
			},
		);

		it('accepts a user as the inviter', async () => {
			const { auth } = setup();

			const { invitation } = await auth.invitations.issue({
				...invite('a@example.com'),
				invitedBy: { id: inviter },
			});

			expect(invitation.invitedBy).toBe(inviter);
		});
	});

	describe('maxPending', () => {
		it('refuses past the limit with INVITATION_LIMIT and the limit, writing nothing', async () => {
			const { auth, events } = setup({ maxPending: 2 });
			await auth.invitations.issue(invite('a@example.com'));
			await auth.invitations.issue(invite('b@example.com'));

			const error = await rejection(
				auth.invitations.issue(invite('c@example.com')),
			);

			expect(error).toBeInstanceOf(InvitationLimitError);
			expect((error as InvitationLimitError).code).toBe('INVITATION_LIMIT');
			expect((error as InvitationLimitError).maxActive).toBe(2);
			expect((await auth.invitations.list('org-1')).items).toHaveLength(2);
			expect(events).toHaveLength(2);
		});

		it('counts per scope, and not the lapsed, the revoked or the accepted', async () => {
			const { auth, clock } = setup({ maxPending: 1 });
			const first = await auth.invitations.issue(invite('a@example.com'));
			await auth.invitations.issue(invite('a@example.com', 'org-2'));
			await auth.invitations.revoke({
				id: first.invitation.id,
				scope: 'org-1',
			});
			await auth.invitations.issue(invite('b@example.com'));
			clock.advance(8 * DAY);

			const { invitation } = await auth.invitations.issue(
				invite('c@example.com'),
			);

			expect(invitation.status).toBe('pending');
		});

		it('lets the address that holds a place take it again at the limit', async () => {
			const { auth } = setup({ maxPending: 1 });
			const first = await auth.invitations.issue(invite('a@example.com'));

			const second = await auth.invitations.issue(invite('a@example.com'));

			expect(second.invitation.id).not.toBe(first.invitation.id);
		});

		it('lets a lapsed address take its place again at the limit', async () => {
			const { auth, clock } = setup({ maxPending: 1 });
			await auth.invitations.issue(invite('a@example.com'));
			clock.advance(8 * DAY);

			const second = await auth.invitations.issue(invite('a@example.com'));

			expect(second.invitation.status).toBe('pending');
		});

		it('keeps the old invitation when a full scope refuses another address', async () => {
			const { auth } = setup({ maxPending: 1 });
			await auth.invitations.issue(invite('a@example.com'));

			await rejection(auth.invitations.issue(invite('b@example.com')));

			expect(
				(await auth.invitations.list('org-1', { status: 'pending' })).items.map(
					(item) => item.email,
				),
			).toEqual(['a@example.com']);
		});
	});

	it('warns and carries on when the events listener throws', async () => {
		const { auth } = setup({
			listener: () => {
				throw new Error('queue down');
			},
		});
		const warnings: { code?: string }[] = [];
		const onWarning = (warning: { code?: string }) => warnings.push(warning);
		process.on('warning', onWarning);

		const { invitation } = await auth.invitations.issue(
			invite('a@example.com'),
		);
		await new Promise((resolve) => setTimeout(resolve, 5));
		process.off('warning', onWarning);

		expect(invitation.status).toBe('pending');
		expect(
			warnings.some((warning) => warning.code === 'JANUS_EVENT_FAILED'),
		).toBe(true);
	});
});
