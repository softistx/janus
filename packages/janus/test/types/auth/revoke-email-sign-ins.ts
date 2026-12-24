/**
 * Revoking an address's e-mailed sign-ins — `revokeEmailSignIns`: asked of a
 * type with no e-mail, and the user handed over instead of the address, which
 * would end nothing. Cases 256 and 257 of the two hundred and fifty-seven —
 * see `fixtures.ts`. The shapes that must keep compiling are at the end of
 * this file.
 */

import type { RevokeEmailSignInsApi } from '../../../src/index';
import { clinic, one, twoFactor } from './fixtures';

async function revokeEmailSignIns() {
	// ── 256. Asked of a type with no e-mail ───────────────────────────────
	// @ts-expect-error staff have no e-mail: nothing was ever mailed to one
	await clinic.staff.revokeEmailSignIns('ada@example.test');

	// ── 257. The user handed over instead of the address ──────────────────
	const user = await one.get('id');
	// @ts-expect-error the address, a string — never the user
	await one.revokeEmailSignIns(user);
}

// ── Allowed: every type with an e-mail has it, password or not ──────────
async function allowed(email: string) {
	await twoFactor.guest.revokeEmailSignIns(email);
	const done: Promise<void> = clinic.patient.revokeEmailSignIns(email);
	const api: RevokeEmailSignInsApi = one;
	return [done, api];
}

export const checked = { revokeEmailSignIns, allowed };
