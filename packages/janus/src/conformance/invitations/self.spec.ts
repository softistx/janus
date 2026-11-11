import { describe, expect, it } from 'bun:test';
import { createMemoryInvitations } from '../../auth/port/memory';
import {
	allInvitationCases,
	describeInvitationStores,
	runInvitationCase,
} from './describe';
import { referenceInvitationHarness } from './reference';

// The suite proved against the reference store, outages included, before any
// adapter runs it.
describeInvitationStores({
	name: 'the reference invitation store',
	harness: referenceInvitationHarness(),
	runner: { describe, it },
});

function theCase(id: string) {
	const found = allInvitationCases.find((c) => c.id === id);
	if (found === undefined) throw new Error(`no ${id} case`);
	return found;
}

describe('the invitation suite itself', () => {
	it('covers every method of the port with an outage case', () => {
		expect(
			allInvitationCases.filter((c) => c.group === 'outage').map((c) => c.id),
		).toEqual([
			'outage.insertInvitation',
			'outage.findInvitation',
			'outage.findInvitationByCodeHash',
			'outage.listScopeInvitations',
			'outage.countPendingInvitations',
			'outage.updateInvitation',
			'outage.deleteScopeInvitations',
			'outage.deleteExpiredInvitations',
			'outage.countScopeInvitations',
			'outage.findPendingInvitation',
		]);
	});

	it('gives every case a unique id', () => {
		const ids = allInvitationCases.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('fails a store that answers null for an outage', async () => {
		let failing = false;
		const inner = createMemoryInvitations();
		const swallowing = {
			...inner,
			findInvitation: async (id: string) =>
				failing ? null : inner.findInvitation(id),
		};

		await expect(
			runInvitationCase(theCase('outage.findInvitation'), {
				open: async () => ({
					store: swallowing,
					faults: {
						async fail() {
							failing = true;
						},
					},
				}),
			}),
		).rejects.toThrow('should reject');
	});

	it('fails a store whose claim lets two concurrent callers win', async () => {
		const inner = createMemoryInvitations();
		const racy = {
			...inner,
			updateInvitation: async (
				id: string,
				_ifVersion: number,
				patch: Parameters<typeof inner.updateInvitation>[2],
			) => {
				const found = await inner.findInvitation(id);
				return found === null ? null : { ...found, ...patch };
			},
		};

		await expect(
			runInvitationCase(theCase('invitations.update.concurrent'), {
				open: async () => ({ store: racy }),
			}),
		).rejects.toThrow('exactly one');
	});

	it('fails a store that lets two pending invitations hold one address', async () => {
		const inner = createMemoryInvitations();
		const loose = { ...inner, insertInvitation: async () => true };

		await expect(
			runInvitationCase(theCase('invitations.insert.one-pending'), {
				open: async () => ({ store: loose }),
			}),
		).rejects.toThrow('false');
	});

	it('reports a run without faults, never passes over it', async () => {
		expect(
			await runInvitationCase(theCase('outage.countPendingInvitations'), {
				open: async () => ({ store: createMemoryInvitations() }),
			}),
		).toEqual({ skipped: expect.stringContaining('faults not provided') });
	});
});
