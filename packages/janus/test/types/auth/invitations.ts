/**
 * Invitations: a block on a user type that has no e-mail or a login that is not the e-mail, an `accept`
 * that is called on an instance without the block, a `beforeAccept` that answers
 * an object, and the `ref`, `order`, `status`, `role` and `lapsed` of `issue`, `list` and
 * `count`, and an `acceptAs`
 * with no user. Cases 139–154, 164 and 241–243 of the two hundred and fifty-seven — see `fixtures.ts`. The shapes that must keep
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

// ── 164. A `lapsed` filter that is neither `exclude` nor `only` ─────────────
// @ts-expect-error "all" is not a lapsed filter
void invited.invitations.list('s', { lapsed: 'all' });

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

// ── 154. An `issue` that leaves the inviter out ─────────────────────────────
// A system issue says `invitedBy: null`; a forgotten inviter is not one.
// @ts-expect-error invitedBy is required: a user, a user id or null
void invited.invitations.issue({
	scope: 's',
	email: 'a@b.c',
	name: 'A',
	role: 'r',
});

// ── 241. An `acceptAs` that names no user ───────────────────────────────────
// @ts-expect-error who accepts? the signed-in user is required
void invited.invitations.acceptAs({ code: 'x' });

// ── 242. A password given to `acceptAs` ─────────────────────────────────────
void invited.invitations.acceptAs({
	code: 'x',
	user: 'u',
	// @ts-expect-error nothing of the user changes: there is no password here
	password: 'p',
});

// ── 243. A session token read off `acceptAs` ────────────────────────────────
async function acceptedAsToken() {
	const joined = await invited.invitations.acceptAs({ code: 'x', user: 'u' });
	// @ts-expect-error no session is opened: they already have theirs
	void joined.token;
}
void acceptedAsToken;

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
	const joined = await several.invitations.acceptAs({
		code: 'x',
		user: { id: 'u' },
	});
	void joined.user.id;
	void joined.invitation.acceptedBy;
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
	await several.invitations.issue({
		scope: 's',
		email: 'a@b.c',
		name: 'A',
		role: 'r',
		invitedBy: null,
	});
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
		lapsed: 'exclude',
	});
}
void allowedInvitations;
