/**
 * Proving a phone from the account: the flow on a type with no phone, a phone
 * that is no string, a user that is no reference, and a confirmation that
 * forgets the request carrying the session. Cases 228–231 of the two hundred
 * and thirty-five — see `fixtures.ts`. The shapes that must keep compiling are
 * at the end.
 */

import { clinic, phones } from './fixtures';

async function flows() {
	// ── 228. changePhone on a type with no phone ──────────────────────────
	// @ts-expect-error patients of this instance have no phone configured
	await clinic.patient.changePhone.request('1', '+237600000001');

	// ── 229. A number that is no string ───────────────────────────────────
	// @ts-expect-error a phone number is the string E.164 writes
	await phones.patient.changePhone.request('1', 237600000001);

	// ── 230. A user that is no reference ──────────────────────────────────
	// @ts-expect-error a user or an id, not a number
	await phones.patient.changePhone.request(1, '+237600000001');

	// ── 231. A confirmation with no request to read the session from ──────
	// @ts-expect-error the request carries the session that proves the user
	await phones.patient.changePhone.confirm('challenge', '123456');
}

/** What must keep compiling: both calls, and the user they answer. */
async function allowed(request: Request) {
	const issued = await phones.patient.changePhone.request('1', '+237600000001');
	const code: string = issued.code;
	const challenge: string = issued.challenge;
	const phone: string = issued.phone;
	const confirmed = await phones.patient.changePhone.confirm(
		request,
		challenge,
		code,
	);
	const proved: boolean = confirmed.phoneVerified;
	void [phone, proved];
}

export const checked = { flows, allowed };
