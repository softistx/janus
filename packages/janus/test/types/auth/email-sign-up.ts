/**
 * Signing up by an e-mailed code or link: a `signUp` that is neither a boolean
 * nor a function, set beside `users`, on a type with no e-mail, another login
 * or a schema the address alone cannot satisfy, the instance's keys set per
 * type, and an issued code or an answer read as if the type did not (or did)
 * sign up. Cases 246–255 of the two hundred and fifty-seven — see
 * `fixtures.ts`. The shapes that must keep compiling are at the end.
 */

import { z } from 'zod';
import { janus } from '../../../src/index';
import { clinic, hasher, store } from './fixtures';

const Invitee = z.object({ email: z.email(), name: z.string().optional() });

export const signUps = janus({
	users: {
		member: {
			schema: Invitee,
			password: { login: 'email' },
			signInCode: { signUp: true },
			magicLink: {
				signUp: async ({ email, userType }) =>
					userType === 'member' && !email.endsWith('@example.org'),
			},
		},
	},
	store,
	hasher,
});

function wiring() {
	// ── 246. signUp as anything but a boolean or a function ───────────────
	janus({
		user: Invitee,
		// @ts-expect-error signUp is true, false or a function
		signInCode: { signUp: 'yes' },
		store,
	});

	// ── 247. A hook that answers something else than a boolean ────────────
	janus({
		user: Invitee,
		// @ts-expect-error only true creates: the hook answers a boolean
		magicLink: { signUp: () => 'yes' },
		store,
	});

	// ── 248. signUp beside users, outside any type ────────────────────────
	// @ts-expect-error with several types, each type names its own signUp
	janus({
		users: { member: { schema: Invitee } },
		magicLink: { signUp: true },
		store,
	});

	// ── 249. A sign-up the address alone cannot satisfy ───────────────────
	janus({
		user: z.object({ email: z.email(), name: z.string() }),
		// @ts-expect-error the user is created from the address alone: name must be optional
		signInCode: { signUp: true },
		store,
	});

	// ── 250. A sign-up on a type whose login is another field ─────────────
	janus({
		user: z.object({ email: z.email(), username: z.string() }),
		password: { login: 'username' },
		// @ts-expect-error a user created from the address has no username to sign in with
		magicLink: { signUp: true },
		store,
		hasher,
	});

	// ── 251. A sign-up on a type with no e-mail ───────────────────────────
	janus({
		user: z.object({ name: z.string().optional() }),
		// @ts-expect-error there is no e-mail field to create the user from
		signInCode: { signUp: true },
		store,
	});

	// ── 252. How many codes stay live, set for one type ───────────────────
	janus({
		users: {
			// @ts-expect-error live is set for the whole instance
			member: { schema: Invitee, signInCode: { live: 'all' } },
		},
		store,
	});

	// ── 253. Magic links switched off for one type ────────────────────────
	janus({
		users: {
			// @ts-expect-error magicLink.enabled is set for the whole instance
			member: { schema: Invitee, magicLink: { enabled: false } },
		},
		store,
	});
}

async function flows() {
	// ── 254. The user of a sign-up link read before its null ──────────────
	const issued = await signUps.member.magicLink.request('a@b.test');
	if (issued !== null) {
		// @ts-expect-error null for an address that signs up on this link
		void issued.user.id;
	}

	// ── 255. `created` read on a type that does not sign up ───────────────
	const signedIn = await clinic.patient.signInCode.confirm('c', '123456');
	// @ts-expect-error patients do not sign up by code: there is no created
	void signedIn.created;
}

/** What must keep compiling: both answers of a type that signs up, and the single-type form. */
async function allowed() {
	const code = await signUps.member.signInCode.request('a@b.test');
	if (code !== null) {
		const id: string | undefined = code.user?.id;
		const email: string = code.email;
		void [id, email];
		const signedIn = await signUps.member.signInCode.confirm(
			code.challenge,
			code.code,
		);
		const created: boolean = signedIn.created;
		const token: string = signedIn.token;
		void [created, token];
	}
	const pending = await signUps.member.magicLink.prepare('a@b.test');
	const link = await pending.send();
	void link?.user?.id;
	const followed = await signUps.member.magicLink.confirm('t');
	const created: boolean = followed.created;

	const single = janus({
		user: Invitee,
		signInCode: { live: 'all', signUp: false },
		magicLink: { enabled: true, signUp: true },
		store,
	});
	const own = await single.signInCode.request('a@b.test');
	// `signUp: false` keeps the user of an issued code non-null.
	if (own !== null) void own.user.id;
	const byLink = await single.magicLink.confirm('t');
	const isNew: boolean = byLink.created;
	void [created, isNew];
}

export const checked = { wiring, flows, allowed };
