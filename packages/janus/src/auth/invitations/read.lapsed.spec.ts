import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { CursorFilterMismatchError } from '../../errors/janus-error';
import { DAY, invite, setup } from './invitations.fixtures';

/** `a` is revoked, `b` lapsed 1 ms ago, `c` issued a day later and live. */
async function seeded() {
	const fixture = setup();
	const { auth, clock } = fixture;
	const a = await auth.invitations.issue(invite('a@example.com'));
	await auth.invitations.revoke({ id: a.invitation.id, scope: 'org-1' });
	await auth.invitations.issue(invite('b@example.com'));
	clock.advance(DAY);
	await auth.invitations.issue(invite('c@example.com'));
	clock.advance(6 * DAY);
	return fixture;
}

const emails = (page: { items: readonly { email: string }[] }) =>
	page.items.map((item) => item.email);

describe('invitations.list and count with lapsed', () => {
	it('leaves lapsed pending invitations out, keeping every other record', async () => {
		const { auth } = await seeded();
		const page = await auth.invitations.list('org-1', { lapsed: 'exclude' });
		expect(emails(page)).toEqual(['a@example.com', 'c@example.com']);
		expect(await auth.invitations.count('org-1', { lapsed: 'exclude' })).toBe(
			2,
		);
	});

	it('keeps only the lapsed ones, the instant of expiry included', async () => {
		const { auth, clock } = await seeded();
		expect(
			emails(await auth.invitations.list('org-1', { lapsed: 'only' })),
		).toEqual(['b@example.com']);
		clock.advance(DAY - 1);
		expect(await auth.invitations.count('org-1', { lapsed: 'only' })).toBe(1);
		clock.advance(1);
		expect(await auth.invitations.count('org-1', { lapsed: 'only' })).toBe(2);
	});

	it('intersects with status, and absent keeps today’s answer', async () => {
		const { auth } = await seeded();
		expect(
			await auth.invitations.count('org-1', {
				status: 'revoked',
				lapsed: 'only',
			}),
		).toBe(0);
		expect(
			await auth.invitations.count('org-1', {
				status: 'pending',
				lapsed: 'exclude',
			}),
		).toBe(1);
		expect(await auth.invitations.count('org-1')).toBe(3);
	});

	it('refuses another value with a TypeError', async () => {
		const { auth } = setup();
		const bad = 'all' as unknown as 'only';
		expect(
			await rejection(auth.invitations.list('org-1', { lapsed: bad })),
		).toBeInstanceOf(TypeError);
		expect(
			await rejection(auth.invitations.count('org-1', { lapsed: bad })),
		).toBeInstanceOf(TypeError);
	});

	it('binds the cursor to the lapsed value', async () => {
		const { auth } = await seeded();
		const first = await auth.invitations.list('org-1', {
			lapsed: 'exclude',
			limit: 1,
		});
		const after = first.nextCursor;
		expect(after).not.toBeNull();
		for (const replay of [
			auth.invitations.list('org-1', { after }),
			auth.invitations.list('org-1', { lapsed: 'only', after }),
		]) {
			expect(await rejection(replay)).toBeInstanceOf(CursorFilterMismatchError);
		}
		const next = await auth.invitations.list('org-1', {
			lapsed: 'exclude',
			after,
		});
		expect(emails(next)).toEqual(['c@example.com']);
	});

	it('counts by paging when the store has no count of its own', async () => {
		const { createMemoryInvitations } = await import('../port/memory');
		const { countScopeInvitations: _omit, ...store } =
			createMemoryInvitations();
		const { auth, clock } = setup({ store });
		await auth.invitations.issue(invite('a@example.com'));
		clock.advance(DAY);
		await auth.invitations.issue(invite('b@example.com'));
		clock.advance(6 * DAY);
		expect(await auth.invitations.count('org-1', { lapsed: 'exclude' })).toBe(
			1,
		);
		expect(await auth.invitations.count('org-1', { lapsed: 'only' })).toBe(1);
	});
});
