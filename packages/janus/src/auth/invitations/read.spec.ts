import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	CursorFilterMismatchError,
	InvalidCursorError,
	InvitationInvalidError,
} from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory/invitations';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.list', () => {
	it('lists a scope oldest first, in pages, without the hash or the version', async () => {
		const { auth } = setup();
		for (const email of ['a', 'b', 'c']) {
			await auth.invitations.issue(invite(`${email}@example.com`));
		}
		await auth.invitations.issue(invite('z@example.com', 'org-2'));

		const first = await auth.invitations.list('org-1', { limit: 2 });
		const second = await auth.invitations.list('org-1', {
			limit: 2,
			after: first.nextCursor,
		});

		expect(first.items.map((item) => item.email)).toEqual([
			'a@example.com',
			'b@example.com',
		]);
		expect(second.items.map((item) => item.email)).toEqual(['c@example.com']);
		expect(second.nextCursor).toBeNull();
		expect(Object.keys(first.items[0] ?? {}).sort()).toEqual([
			'acceptedAt',
			'acceptedBy',
			'createdAt',
			'email',
			'expiresAt',
			'id',
			'invitedBy',
			'locale',
			'name',
			'ref',
			'resentBy',
			'revokedAt',
			'revokedBy',
			'role',
			'scope',
			'status',
			'type',
			'updatedAt',
		]);
	});

	it('filters by status, and lists a lapsed pending invitation as pending', async () => {
		const { auth, clock } = setup();
		const a = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.issue(invite('b@example.com'));
		await auth.invitations.revoke({ id: a.invitation.id, scope: 'org-1' });
		clock.advance(30 * DAY);

		const pending = await auth.invitations.list('org-1', { status: 'pending' });
		const revoked = await auth.invitations.list('org-1', { status: 'revoked' });
		const accepted = await auth.invitations.list('org-1', {
			status: 'accepted',
		});

		expect(pending.items.map((item) => item.email)).toEqual(['b@example.com']);
		expect(revoked.items.map((item) => item.email)).toEqual(['a@example.com']);
		expect(accepted.items).toEqual([]);
	});

	it('answers an empty page for a scope without invitations or one that is none', async () => {
		const { auth } = setup();

		for (const scope of ['nothing', '', undefined, 3]) {
			expect(await auth.invitations.list(scope as never)).toEqual({
				items: [],
				nextCursor: null,
			});
		}
	});

	it('refuses a cursor that is no id, and a limit or a status that cannot be', async () => {
		const { auth } = setup();

		expect(
			await rejection(auth.invitations.list('org-1', { after: 'x' })),
		).toBeInstanceOf(InvalidCursorError);
		expect(
			await rejection(auth.invitations.list('org-1', { limit: 0 })),
		).toBeInstanceOf(TypeError);
		expect(
			await rejection(
				auth.invitations.list('org-1', { status: 'lapsed' as never }),
			),
		).toBeInstanceOf(TypeError);
	});
});

describe('invitations.preview', () => {
	it('answers the invitation a code names, without spending it', async () => {
		const { auth, store } = setup();
		const { invitation, code } = await auth.invitations.issue(
			invite('a@example.com'),
		);

		const first = await auth.invitations.preview(code);
		const second = await auth.invitations.preview(code);

		expect(first).toEqual({
			id: invitation.id,
			scope: 'org-1',
			email: 'a@example.com',
			name: 'Grace',
			role: 'member',
			locale: null,
			type: 'user',
			expiresAt: invitation.expiresAt,
			needsPassword: true,
		});
		expect(second).toEqual(first);
		expect(first).not.toHaveProperty('invitedBy');
		expect(first).not.toHaveProperty('status');
		expect((await store.findInvitation(invitation.id))?.version).toBe(0);
		expect(JSON.stringify(first)).not.toContain(code);
	});

	it('says a password is not needed only for a user who can sign in with theirs', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		const unproved = await auth.invitations.issue(invite('grace@example.com'));
		expect((await auth.invitations.preview(unproved.code)).needsPassword).toBe(
			true,
		);

		await auth.verifyEmail.proveFirst(user);
		const proved = await auth.invitations.issue(invite('grace@example.com'));
		// proveFirst dropped the password: a proved account without one needs one.
		expect((await auth.invitations.preview(proved.code)).needsPassword).toBe(
			true,
		);

		await auth.setPassword(user, password);
		const signsIn = await auth.invitations.issue(invite('grace@example.com'));
		expect((await auth.invitations.preview(signsIn.code)).needsPassword).toBe(
			false,
		);
	});

	it('refuses every code that names no pending invitation with the one code', async () => {
		const { auth, clock } = setup();
		const revoked = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({
			id: revoked.invitation.id,
			scope: 'org-1',
		});
		const lapsed = await auth.invitations.issue(invite('b@example.com'));
		const resent = await auth.invitations.issue(invite('c@example.com'));
		const fresh = await auth.invitations.resend({
			id: resent.invitation.id,
			scope: 'org-1',
		});
		clock.advance(7 * DAY);

		const messages = new Set<string>();
		for (const code of [
			revoked.code,
			lapsed.code,
			resent.code,
			fresh.code,
			'x'.repeat(43),
			'short',
			'',
			undefined,
			3,
		]) {
			const error = await rejection(auth.invitations.preview(code as never));
			expect(error).toBeInstanceOf(InvitationInvalidError);
			expect((error as InvitationInvalidError).code).toBe('INVITATION_INVALID');
			messages.add((error as Error).message);
		}
		expect(messages.size).toBe(1);
	});

	it('still previews a code the instant before it lapses', async () => {
		const { auth, clock } = setup();
		const { code } = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(7 * DAY - 1);

		expect((await auth.invitations.preview(code)).email).toBe('a@example.com');
	});
});

describe('invitations.get', () => {
	it('answers the invitation of that scope as list does, and null for another scope or an unknown id', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const [listed] = (await auth.invitations.list('org-1')).items;

		const found = await auth.invitations.get({
			id: issued.invitation.id,
			scope: 'org-1',
		});

		expect(found).toEqual(listed ?? null);
		expect(found?.ref).toBeNull();
		expect(
			await auth.invitations.get({ id: issued.invitation.id, scope: 'org-2' }),
		).toBeNull();
		expect(
			await auth.invitations.get({ id: 'nope', scope: 'org-1' }),
		).toBeNull();
		expect(
			await auth.invitations.get({ id: issued.invitation.id, scope: '' }),
		).toBeNull();
	});

	it('lets a store failure throw instead of answering null', async () => {
		const memory = createMemoryInvitations();
		const { auth } = setup({
			store: {
				...memory,
				findInvitation: async () => {
					throw new Error('down');
				},
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		expect(
			await rejection(
				auth.invitations.get({ id: issued.invitation.id, scope: 'org-1' }),
			),
		).toBeInstanceOf(Error);
	});
});

describe('invitations.list cursor binding', () => {
	it('refuses a cursor replayed against another scope, status, role, ref or order', async () => {
		const { auth } = setup();
		for (const email of ['a', 'b', 'c']) {
			await auth.invitations.issue(invite(`${email}@example.com`));
		}
		const base = { scope: 'org-1', status: 'pending' as const, limit: 1 };
		const first = await auth.invitations.list(base.scope, {
			status: base.status,
			limit: 1,
		});
		const after = first.nextCursor;
		expect(after).not.toBeNull();

		const replays = [
			auth.invitations.list('org-2', { status: 'pending', after }),
			auth.invitations.list('org-1', { status: 'revoked', after }),
			auth.invitations.list('org-1', { after }),
			auth.invitations.list('org-1', {
				status: 'pending',
				role: 'admin',
				after,
			}),
			auth.invitations.list('org-1', { status: 'pending', ref: 'r', after }),
			auth.invitations.list('org-1', {
				status: 'pending',
				order: 'desc',
				after,
			}),
		];
		for (const replay of replays) {
			const error = await rejection(replay);
			expect(error).toBeInstanceOf(CursorFilterMismatchError);
			expect((error as CursorFilterMismatchError).code).toBe(
				'CURSOR_FILTER_MISMATCH',
			);
		}
	});

	it('still pages through the filter the cursor was issued for', async () => {
		const { auth } = setup();
		for (const email of ['a', 'b', 'c']) {
			await auth.invitations.issue(invite(`${email}@example.com`));
		}
		const seen: string[] = [];
		let after: string | null = null;
		do {
			const page = await auth.invitations.list('org-1', {
				status: 'pending',
				limit: 1,
				after,
			});
			seen.push(...page.items.map((item) => item.email));
			after = page.nextCursor;
		} while (after !== null);
		expect(seen).toEqual(['a@example.com', 'b@example.com', 'c@example.com']);
	});
});
