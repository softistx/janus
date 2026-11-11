/**
 * Invitations: a block on a user type that has no e-mail or a login that is not the e-mail, an `accept`
 * that is called on an instance without the block, a `beforeAccept` that answers
 * an object, and the `ref`, `order`, `status` and `role` of `issue`, `list` and
 * `count`, a list of user types (unknown, empty, repeated, unusable) and a `type` on `issue` (wrong, unlisted, missing). Cases 139–161 of the one hundred and sixty-one — see `fixtures.ts`. The shapes that must keep
 * compiling are at the end.
 */

import { z } from 'zod';
import { createMemoryInvitations, janus } from '../../../src/index';
import { clinic, hasher, one, Patient, Staff, store } from './fixtures';

const block = {
	store: createMemoryInvitations(),
	create: () => ({}),
	onAccepted: async () => {},
};

// ── 139. A user type with no e-mail ─────────────────────────────────────────
janus({
	users: { guest: { schema: z.object({ name: z.string() }) } },
	store,
	hasher,
	// @ts-expect-error the invitation is for an address: the type has no e-mail
	invitations: { ...block, type: 'guest' },
});

// ── 140. A password login that is not the e-mail ────────────────────────────
janus({
	users: { staff: { schema: Staff, password: { login: 'username' } } },
	store,
	hasher,
	// @ts-expect-error staff signs in with a username, not an e-mail
	invitations: { ...block, type: 'staff' },
});

// ── 141. Several user types and no `type` ───────────────────────────────────
janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: { schema: Staff, password: { login: 'username' } },
	},
	store,
	hasher,
	// @ts-expect-error which of the two does an invitation make?
	invitations: block,
});

// ── 142. `accept` on an instance without the block ──────────────────────────
// @ts-expect-error no `invitations` block, no `auth.invitations`
void one.invitations.accept({ code: 'x' });

// ── 143. A `type` that is no user type of the instance ─────────────────────
janus({
	users: {
		patient: { schema: Patient, password: { login: 'email' } },
		staff: { schema: Staff, password: { login: 'username' } },
	},
	store,
	hasher,
	// @ts-expect-error "nurse" is not one of the two user types
	invitations: { ...block, type: 'nurse' },
});

// ── 144. A `beforeAccept` that answers something else than a boolean ───────
janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	invitations: {
		...block,
		// @ts-expect-error a refusal is `false`, not an object
		beforeAccept: async () => ({ refuse: true }),
	},
});

const invited = janus({
	user: z.object({ email: z.email(), name: z.string() }),
	password: { login: 'email' },
	store,
	hasher,
	invitations: block,
});

// ── 145. A `ref` that is not a string ──────────────────────────────────────
void invited.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
	// @ts-expect-error a ref is a string
	ref: 5,
});

// ── 146. A `ref` filter that is not a string ────────────────────────────────
// @ts-expect-error a ref is a string
void invited.invitations.list('s', { ref: 5 });

// ── 147. An `order` that is neither `asc` nor `desc` ────────────────────────
// @ts-expect-error "up" is not an order
void invited.invitations.list('s', { order: 'up' });

// ── 148. A `status` that is none of the statuses ────────────────────────────
// @ts-expect-error "x" is not a status
void invited.invitations.count('s', { status: 'x' });

// ── 149. A `role` that is not a string ──────────────────────────────────────
// @ts-expect-error a role is a string
void invited.invitations.count('s', { role: 1 });

// ── 150. A `get` without its scope ──────────────────────────────────────────
// @ts-expect-error a scope is required
void invited.invitations.get({ id: 'i' });

// ── 151. A `get` with a numeric id ──────────────────────────────────────────
// @ts-expect-error an id is a string
void invited.invitations.get({ id: 5, scope: 's' });

// ── 152. A `by` that is not a string, on `revoke` ───────────────────────────
// @ts-expect-error the actor is a user id, a string
void invited.invitations.revoke({ id: 'i', scope: 's', by: 5 });

// ── 153. A `by` that is not a string, on `resend` ───────────────────────────
// @ts-expect-error the actor is a user id, a string
void invited.invitations.resend({ id: 'i', scope: 's', by: 5 });

// ── 154. A list with a type that is no user type of the instance ────────────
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

// ── 155. A list holding a type whose password login is not its e-mail ───────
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

// ── 156. A list holding a type with no e-mail ───────────────────────────────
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

// ── 157. A `type` that is not a string on `issue` ───────────────────────────
void invited.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
	// @ts-expect-error a type is a user type's name
	type: 5,
});

// ── 158. An `issue` for a user type the block does not list ─────────────────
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

// ── 159. An `issue` with several types listed and no `type` ─────────────────
// @ts-expect-error which of the two types is the invitation for?
void listed.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
	invitedBy: { id: 'u' } as never,
});

// ── 160. An empty list of types ─────────────────────────────────────────────
janus({
	users: { patient: { schema: Patient, password: { login: 'email' } } },
	store,
	hasher,
	// @ts-expect-error a list names at least one user type
	invitations: { ...block, type: [] },
});

// ── 161. A user type listed twice ───────────────────────────────────────────
janus({
	users: { patient: { schema: Patient, password: { login: 'email' } } },
	store,
	hasher,
	// @ts-expect-error "patient" is listed twice
	invitations: { ...block, type: ['patient', 'patient'] },
});

/** What must keep compiling: no refusal lives below. */
async function allowedInvitations() {
	const single = janus({
		user: z.object({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store,
		hasher,
		invitations: block,
	});
	const accepted = await single.invitations.accept({
		code: 'x',
		password: 'p',
	});
	if (accepted.status === 'signedIn') void accepted.token;
	if (accepted.status === 'signIn') void accepted.user.id;

	const several = janus({
		users: {
			patient: { schema: Patient, password: { login: 'email' } },
			staff: { schema: Staff, password: { login: 'username' } },
		},
		store,
		hasher,
		invitations: { ...block, type: 'patient' },
	});
	await several.invitations.accept({ code: 'x', device: null });
	const mixed = janus({
		users: {
			patient: { schema: Patient, password: { login: 'email' } },
			guest: { schema: z.object({ email: z.email() }) },
		},
		store,
		hasher,
		invitations: { ...block, type: ['patient', 'guest'] },
	});
	await mixed.invitations.issue({
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		invitedBy: { id: 'u' } as never,
		type: 'guest',
	});
	janus({
		user: z.object({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store,
		hasher,
		invitations: {
			...block,
			beforeAccept: async ({ user }) => user === null || user.type === 'user',
		},
	});
	void clinic;
	await several.invitations.list('s', {
		ref: 'r',
		role: 'admin',
		order: 'desc',
	});
	await several.invitations.get({ id: 'i', scope: 's' });
	await several.invitations.revoke({ id: 'i', scope: 's', by: 'u' });
	await several.invitations.resend({ id: 'i', scope: 's', by: 'u' });
	await several.invitations.revoke({ id: 'i', scope: 's' });
	await several.invitations.count('s', {
		status: 'pending',
		role: 'admin',
		ref: 'r',
	});
}
void allowedInvitations;
