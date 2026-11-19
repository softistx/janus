/**
 * Signing out everywhere with a cut-off: an `issuedBefore` that is a number
 * of milliseconds, or an ISO string. Cases 113 and 114 of the one hundred and
 * ninety-seven — see `fixtures.ts`. The shape that must keep compiling follows.
 */

import { one } from './fixtures';

export async function signOut() {
	const user = await one.signIn({ email: 'a@b.test', password: 'secret123' });

	// ── 113. A cut-off given as milliseconds ──────────────────────────────
	// @ts-expect-error issuedBefore is a Date: a number would read as no moment at all
	await one.signOutEverywhere(user.user, { issuedBefore: Date.now() });

	// ── 114. A cut-off given as an ISO string ─────────────────────────────
	// @ts-expect-error issuedBefore is a Date: parse the string before handing it over
	await one.signOutEverywhere(user.user, { issuedBefore: '2026-01-01' });

	// ── Allowed: an except beside a cut-off ───────────────────────────────
	await one.signOutEverywhere(user.user, {
		except: user.session.id,
		issuedBefore: new Date(),
	});
}
