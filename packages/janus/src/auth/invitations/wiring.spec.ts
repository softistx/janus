import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher, person } from '../../../test/auth';
import { janus } from '../janus';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';

const wire = (invitations: Record<string, unknown>) => () =>
	janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher,
		invitations: invitations as never,
	});

const valid = {
	store: createMemoryInvitations(),
	create: () => ({}),
	onAccepted: async () => {},
};

describe('janus({ invitations }): wiring', () => {
	it('wires with the defaults', () => {
		expect(wire(valid)).not.toThrow();
	});

	it('has no auth.invitations without the block', () => {
		const auth = janus({
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
		});

		// @ts-expect-error no `invitations` block, no `auth.invitations`
		expect(auth.invitations).toBeUndefined();
	});

	it.each([
		['not an object', 3, 'janus: invitations must be an object'],
		['create', { ...valid, create: undefined }, 'janus: invitations.create'],
		[
			'onAccepted',
			{ ...valid, onAccepted: 'yes' },
			'janus: invitations.onAccepted',
		],
		[
			'beforeAccept',
			{ ...valid, beforeAccept: 'yes' },
			'janus: invitations.beforeAccept must be a function',
		],
		['events', { ...valid, events: 'yes' }, 'janus: invitations.events'],
		['lifetime', { ...valid, lifetime: 'soon' }, 'janus: invitations.lifetime'],
		[
			'maxPending',
			{ ...valid, maxPending: 0 },
			'janus: invitations.maxPending',
		],
		[
			'maxPending',
			{ ...valid, maxPending: 10_001 },
			'janus: invitations.maxPending',
		],
		[
			'maxPending',
			{ ...valid, maxPending: 1.5 },
			'janus: invitations.maxPending',
		],
		['type', { ...valid, type: 'ghost' }, 'janus: invitations.type'],
	])('refuses a bad %s at wiring', (_name, invitations, message) => {
		expect(wire(invitations as never)).toThrow(message);
		expect(wire(invitations as never)).toThrow(TypeError);
	});

	it('refuses a store missing a method, naming the call to fix', () => {
		const { insertInvitation: _, ...store } = createMemoryInvitations();

		expect(wire({ ...valid, store })).toThrow(
			'janus: invitations.store: the invitation store has no method insertInvitation',
		);
	});

	it('wants the user type named when there are several', () => {
		const several = (invitations: Record<string, unknown>) => () =>
			janus({
				users: {
					patient: { schema: person, password: { login: 'email' } },
					staff: {
						schema: z.object({ email: z.email(), name: z.string() }),
						password: { login: 'email' },
					},
				},
				store: createMemoryStores(),
				hasher,
				invitations: invitations as never,
			});

		expect(several(valid)).toThrow('janus: invitations.type');
		expect(several({ ...valid, type: 'staff' })).not.toThrow();
	});

	it('refuses a user type whose password login is not the e-mail, and takes one with no password', () => {
		const typed = (user: Record<string, unknown>) => () =>
			janus({
				users: { member: user },
				store: createMemoryStores(),
				hasher,
				invitations: { ...valid, type: 'member' } as never,
			} as never);

		expect(typed({ schema: person, password: { login: 'nickname' } })).toThrow(
			'janus: invitations.type: "member" must have no password, or sign in with a password whose login is its e-mail',
		);
		expect(typed({ schema: person })).not.toThrow();
	});

	it('takes a list of user types, and refuses an empty one, a repeated name, an unknown name and a bad member', () => {
		const several = (type: unknown) => () =>
			janus({
				users: {
					patient: { schema: person, password: { login: 'email' } },
					guest: { schema: person },
					staff: { schema: person, password: { login: 'nickname' } },
				},
				store: createMemoryStores(),
				hasher,
				invitations: { ...valid, type } as never,
			} as never);

		expect(several(['patient', 'guest'])).not.toThrow();
		expect(several([])).toThrow(
			'janus: invitations.type must be a user type, or a non-empty list of distinct user types',
		);
		expect(several(['guest', 'guest'])).toThrow(
			'janus: invitations.type: "guest" is listed twice',
		);
		expect(several(['guest', 'nurse'])).toThrow(
			'janus: invitations.type: "nurse" is not a user type of this instance',
		);
		expect(several(['guest', 'staff'])).toThrow(
			'janus: invitations.type: "staff" must have no password',
		);
		expect(several(['guest', 'staff'])).toThrow(TypeError);
		expect(several(3)).toThrow(
			'janus: invitations.type must be a user type, or a non-empty list',
		);
	});

	it('refuses a user type named invitations', () => {
		expect(() =>
			janus({
				users: {
					invitations: { schema: person, password: { login: 'email' } },
				},
				store: createMemoryStores(),
				hasher,
			} as never),
		).toThrow(TypeError);
	});
});
