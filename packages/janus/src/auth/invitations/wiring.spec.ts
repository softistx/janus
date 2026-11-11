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

	it('refuses a user type that cannot accept: no password, or a login that is not the e-mail', () => {
		const typed = (user: Record<string, unknown>) => () =>
			janus({
				users: { member: user },
				store: createMemoryStores(),
				hasher,
				invitations: { ...valid, type: 'member' } as never,
			} as never);

		expect(typed({ schema: person })).toThrow(
			'janus: invitations.type: "member" must sign in with a password',
		);
		expect(typed({ schema: person, password: { login: 'nickname' } })).toThrow(
			'whose login is its e-mail',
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
