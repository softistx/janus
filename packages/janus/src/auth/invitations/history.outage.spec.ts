import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { accepted, lapsed } from './history.fixtures';
import { setup } from './invitations.fixtures';

const page = { status: null, first: 50, after: null } as const;

/** A store that throws a StoreFailure on call `nth` of `method`, and answers like the memory store otherwise. */
function failing(
	method:
		| 'findInvitationByCodeHash'
		| 'listScopeInvitations'
		| 'findPendingInvitation'
		| 'insertInvitation',
	nth: number,
	store: InvitationStore = createMemoryInvitations(),
): InvitationStore {
	const target = store[method];
	if (target === undefined) throw new Error(`the store has no ${method}`);
	const original = target.bind(store) as (...args: never[]) => unknown;
	let calls = 0;
	(store as unknown as Record<string, unknown>)[method] = (
		...args: never[]
	) => {
		calls += 1;
		if (calls === nth) {
			throw new StoreFailure('down', { operation: method });
		}
		return original(...args);
	};
	return store;
}

describe('invitations.importHistory: a store outage', () => {
	it.each([
		['insertInvitation', 2],
		['findInvitationByCodeHash', 2],
	] as const)(
		'propagates a StoreFailure from %s and keeps the records before it',
		async (method, nth) => {
			const store = failing(method, nth);
			const { auth } = setup({ store });
			const records = [accepted('o1'), accepted('o2'), accepted('o3')];

			const error = await rejection(
				auth.invitations.importHistory(records as never),
			);

			expect(error).toBeInstanceOf(StoreFailure);
			expect(
				(await store.listScopeInvitations('org-1', page)).items,
			).toHaveLength(1);
		},
	);

	it('propagates a StoreFailure from findPendingInvitation (the pending-held lookup)', async () => {
		const store = failing('findPendingInvitation', 1);
		const { auth } = setup({ store });

		const error = await rejection(
			auth.invitations.importHistory([accepted('p0'), lapsed('p1')] as never),
		);

		expect(error).toBeInstanceOf(StoreFailure);
	});

	it('propagates a StoreFailure from listScopeInvitations when the store has no findPendingInvitation', async () => {
		const { findPendingInvitation: _omit, ...memory } =
			createMemoryInvitations();
		const store = failing('listScopeInvitations', 1, memory);
		const { auth } = setup({ store });

		const error = await rejection(
			auth.invitations.importHistory([accepted('p0'), lapsed('p1')] as never),
		);

		expect(error).toBeInstanceOf(StoreFailure);
	});

	it('reports pending-held for a store whose insertInvitation answers false', async () => {
		const store = createMemoryInvitations();
		store.insertInvitation = async () => false;
		const { auth } = setup({ store });

		const report = await auth.invitations.importHistory([
			lapsed('f1'),
		] as never);

		expect(report).toMatchObject({ inserted: 0, refused: 1 });
		expect(report.items[0]).toMatchObject({ reason: 'pending-held' });
	});
});
