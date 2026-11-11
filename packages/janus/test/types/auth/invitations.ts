/**
 * Invitations: a block on a user type that cannot accept one, and an `accept`
 * that is called on an instance without the block. Cases 139–144 of the
 * one hundred and forty-four — see `fixtures.ts`. The shapes that must keep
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

// ── 139. A user type with no password ───────────────────────────────────────
janus({
	users: { guest: { schema: z.object({ email: z.email() }) } },
	store,
	hasher,
	// @ts-expect-error the invitee chooses a password: the type has none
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
}
void allowedInvitations;
