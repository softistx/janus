import { describe, expect, it } from 'bun:test';
import { assertInvitationStore } from './assert-invitations';
import { createMemoryInvitations } from './memory';

describe('assertInvitationStore', () => {
	it('accepts a complete store and reports the optional capability', () => {
		expect(assertInvitationStore(createMemoryInvitations(), 'janus')).toEqual({
			collectExpired: true,
		});
	});

	it('reports a store without deleteExpiredInvitations as not collecting, not as broken', () => {
		const { deleteExpiredInvitations: _, ...store } = createMemoryInvitations();

		expect(assertInvitationStore(store, 'janus')).toEqual({
			collectExpired: false,
		});
	});

	it('names the missing method and the call to fix', () => {
		const { findInvitationByCodeHash: _, ...store } = createMemoryInvitations();

		expect(() => assertInvitationStore(store, 'janus')).toThrow(
			'janus: the invitation store has no method findInvitationByCodeHash, which the port requires',
		);
	});

	it('refuses a store that is not an object', () => {
		for (const bad of [undefined, null, 'store', 3]) {
			expect(() => assertInvitationStore(bad, 'janus')).toThrow(TypeError);
		}
	});

	it('refuses an optional method that is not a function', () => {
		expect(() =>
			assertInvitationStore(
				{ ...createMemoryInvitations(), deleteExpiredInvitations: 'yes' },
				'janus',
			),
		).toThrow('deleteExpiredInvitations must be a function or absent');
		expect(() =>
			assertInvitationStore(
				{ ...createMemoryInvitations(), findPendingInvitation: 'yes' },
				'janus',
			),
		).toThrow('findPendingInvitation must be a function or absent');
	});
});
