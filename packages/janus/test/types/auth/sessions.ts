/**
 * Listing and revoking one user's sessions: a `deviceLabel` that is no
 * string, and a session id that is no string. Cases 184 and 185 of the one
 * hundred and ninety-seven — see `fixtures.ts`. The shape that must keep
 * compiling follows.
 */

import { one } from './fixtures';

export async function sessions() {
	const user = await one.signIn({ email: 'a@b.test', password: 'secret123' });

	// ── 184. A device label that is not a string ──────────────────────────
	await one.signIn(
		{ email: 'a@b.test', password: 'secret123' },
		// @ts-expect-error deviceLabel is the user agent or a name, a string
		{ deviceLabel: 42 },
	);

	// ── 185. A session given as a number ──────────────────────────────────
	// @ts-expect-error a session is revoked by its id, a string
	await one.sessions.revoke(user.user, 42);

	// ── Allowed: list, then revoke one; a label on sign-in ────────────────
	const listed = await one.sessions.list(user.user);
	await one.sessions.revoke(user.user.id, listed[0]?.id ?? '');
	await one.signIn(
		{ email: 'a@b.test', password: 'secret123' },
		{ deviceLabel: 'Firefox on Linux' },
	);
}
