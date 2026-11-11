import { describe, expect, it } from 'bun:test';
import { MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { findPending } from './find-pending';
import { invite, setup } from './invitations.fixtures';

describe('findPending', () => {
	it('asks the store for the address when it can, without listing', async () => {
		const memory = createMemoryInvitations();
		let listed = 0;
		let asked = 0;
		const store: InvitationStore = {
			...memory,
			listScopeInvitations: (scope, page) => {
				listed += 1;
				return memory.listScopeInvitations(scope, page);
			},
			findPendingInvitation: (scope, email) => {
				asked += 1;
				return (
					memory.findPendingInvitation?.(scope, email) ?? Promise.resolve(null)
				);
			},
		};
		const { auth } = setup({ store });
		await auth.invitations.issue(invite('a@example.com'));
		listed = 0;
		asked = 0;

		expect((await findPending(store, 'org-1', 'a@example.com'))?.email).toBe(
			'a@example.com',
		);
		expect(await findPending(store, 'org-1', 'b@example.com')).toBeNull();
		expect({ asked, listed }).toEqual({ asked: 2, listed: 0 });
	});

	it('pages the pending ones of the scope when the store has no such method', async () => {
		const { findPendingInvitation: _omit, ...store } =
			createMemoryInvitations();
		const { auth } = setup({ store });
		await auth.invitations.issue(invite('a@example.com'));

		expect((await findPending(store, 'org-1', 'a@example.com'))?.email).toBe(
			'a@example.com',
		);
		expect(await findPending(store, 'org-1', 'b@example.com')).toBeNull();
		expect(await findPending(store, 'org-2', 'a@example.com')).toBeNull();
	});

	it('follows the cursor past the first page in the fallback', async () => {
		const { findPendingInvitation: _omit, ...store } =
			createMemoryInvitations();
		const { auth } = setup({ store, maxPending: MAX_PAGE_SIZE + 5 });
		for (let i = 0; i < MAX_PAGE_SIZE + 1; i += 1) {
			await auth.invitations.issue(invite(`u${i}@example.com`));
		}
		const last = `u${MAX_PAGE_SIZE}@example.com`;
		expect((await findPending(store, 'org-1', last))?.email).toBe(last);
	});
});
