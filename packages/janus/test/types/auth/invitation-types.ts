/**
 * Invitations for several user types: a list that names an unknown, unusable,
 * empty or repeated type, and the `type` of `issue` (not a string, none of the
 * listed names, missing with several). Cases 155–162 of the one hundred and
 * ninety-eight — see `fixtures.ts`. The shape that must keep compiling is at the
 * end.
 */

import { z } from 'zod';
import { createMemoryInvitations, janus } from '../../../src/index';
import { hasher, Patient, Staff, store } from './fixtures';

const block = {
	store: createMemoryInvitations(),
	create: () => ({}),
	onAccepted: async () => {},
};

const single = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	invitations: block,
});

// ── 155. A list with a type that is no user type of the instance ────────────
janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: { schema: Staff, password: { login: 'username' } },
	},
	store,
	hasher,
	// @ts-expect-error "nurse" is not one of the two user types
	invitations: { ...block, type: ['patient', 'nurse'] },
});

// ── 156. A list holding a type whose password login is not its e-mail ───────
janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: { schema: Staff, password: { login: 'username' } },
	},
	store,
	hasher,
	// @ts-expect-error staff signs in with a username: the invitee cannot choose a password for an address
	invitations: { ...block, type: ['patient', 'staff'] },
});

// ── 157. A list holding a type with no e-mail ───────────────────────────────
janus({
	users: {
		patient: { schema: Patient },
		guest: { schema: z.object({ name: z.string() }) },
	},
	store,
	hasher,
	// @ts-expect-error a passwordless type still needs an address to invite
	invitations: { ...block, type: ['patient', 'guest'] },
});

// ── 158. A `type` that is not a string on `issue` ───────────────────────────
void single.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
	// @ts-expect-error a type is a user type's name
	type: 5,
});

// ── 159. An `issue` for a user type the block does not list ─────────────────
const listed = janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		guest: { schema: z.object({ email: z.email() }) },
	},
	store,
	hasher,
	invitations: { ...block, type: ['patient', 'guest'] },
});
void listed.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
	// @ts-expect-error "nurse" is none of the listed types
	type: 'nurse',
});

// ── 160. An `issue` with several types listed and no `type` ─────────────────
// @ts-expect-error which of the two types is the invitation for?
void listed.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
});

// ── 161. An empty list of types ─────────────────────────────────────────────
janus({
	users: { patient: { schema: Patient, password: { login: 'email' } } },
	store,
	hasher,
	// @ts-expect-error a list names at least one user type
	invitations: { ...block, type: [] },
});

// ── 162. A user type listed twice ───────────────────────────────────────────
janus({
	users: { patient: { schema: Patient, password: { login: 'email' } } },
	store,
	hasher,
	// @ts-expect-error "patient" is listed twice
	invitations: { ...block, type: ['patient', 'patient'] },
});

/** What must keep compiling: no refusal lives below. */
async function allowedInvitationTypes() {
	await listed.invitations.issue({
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		invitedBy: { id: 'u' } as never,
		type: 'guest',
	});
	await listed.invitations.issue({
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		invitedBy: { id: 'u' } as never,
		type: 'patient',
	});
	await single.invitations.issue({
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		invitedBy: { id: 'u' } as never,
	});
}
void allowedInvitationTypes;
