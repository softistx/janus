/**
 * Codes sent to a phone: a `phone` that names no string field, a
 * schema declaring the `phoneVerified` janus sets, a sign-up the number alone
 * cannot satisfy, the flow on a type with no phone, the proof read off a user
 * who has none, and an issued code read before its `null`s. Cases 214–223 of
 * the two hundred and twenty-seven — see `fixtures.ts`. The shapes that must
 * keep compiling are at the end.
 */

import { z } from 'zod';
import { janus } from '../../../src/index';
import { clinic, hasher, Member, phones, store } from './fixtures';

function wiring() {
	// ── 214. A phone field the schema does not have ───────────────────────
	janus({
		user: Member,
		// @ts-expect-error "mobile" is not a string field of the schema
		phone: 'mobile',
		store,
	});

	// ── 215. A phone field that holds no string ────────────────────────────
	janus({
		user: z.object({ email: z.email(), phone: z.number() }),
		// @ts-expect-error a number is kept as the string E.164 writes
		phone: { field: 'phone' },
		store,
	});

	// ── 216. A phone type whose schema declares phoneVerified ─────────────
	janus({
		// @ts-expect-error janus sets phoneVerified on every user of a type with a phone
		user: z.object({ phone: z.string(), phoneVerified: z.boolean() }),
		phone: 'phone',
		store,
	});

	// ── 217. A sign-up the phone number alone cannot satisfy ──────────────
	janus({
		user: z.object({ phone: z.string(), name: z.string() }),
		// @ts-expect-error the user is created from the number alone: name must be optional
		phone: { field: 'phone', signUp: true },
		store,
	});

	// ── 218. signUp as anything but a boolean ─────────────────────────────
	janus({
		user: Member,
		// @ts-expect-error signUp is true or false
		phone: { field: 'phone', signUp: 'yes' },
		store,
	});

	// ── 219. A phone beside users, outside any type ───────────────────────
	// @ts-expect-error with several types, each type names its own phone
	janus({
		users: { member: { schema: Member } },
		phone: 'phone',
		store,
		hasher,
	});
}

function besideAnEmail() {
	// ── 223. A required phone beside an e-mail ────────────────────────────
	janus({
		user: z.object({ email: z.email(), phone: z.string() }),
		password: { login: 'email' },
		// @ts-expect-error beside an e-mail an unproved number must be detachable
		phone: 'phone',
		store,
		hasher,
	});
	// Optional, it compiles.
	janus({
		user: z.object({ email: z.email(), phone: z.string().optional() }),
		password: { login: 'email' },
		phone: 'phone',
		store,
		hasher,
	});
}

async function flows() {
	// ── 220. A phone code on a type with no phone ─────────────────────────
	// @ts-expect-error patients of this instance have no phone configured
	await clinic.patient.phoneCode.request('+237600000001');

	// ── 221. The phone's proof read off a user of a type with no phone ────
	const patient = await clinic.patient.create({
		email: 'a@b.test',
		birthDate: '1815-12-10',
	});
	// @ts-expect-error a type with no phone has no phoneVerified
	void patient.phoneVerified;

	// ── 222. The user of a sign-up code read before its null ──────────────
	const issued = await phones.member.phoneCode.request('+237600000001');
	if (issued !== null) {
		// @ts-expect-error null for a number that signs up on this code
		void issued.user.id;
	}
}

/** What must keep compiling: both codes on a type with both, the proof on its users. */
async function allowed() {
	const byPhone = await phones.patient.phoneCode.request('+237600000001');
	if (byPhone !== null) {
		const phone: string = byPhone.phone;
		const id: string = byPhone.user.id;
		const proved: boolean = byPhone.user.phoneVerified;
		void [phone, id, proved];
	}
	const byMail = await phones.patient.signInCode.request('a@b.test');
	void byMail;

	const pending = await phones.member.phoneCode.prepare('+237600000001');
	const challenge: string = pending.challenge;
	const signedIn = await phones.member.phoneCode.confirm(challenge, '123456');
	const token: string = signedIn.token;
	const proved: boolean = signedIn.user.phoneVerified;
	void [token, proved];
}

export const checked = { wiring, besideAnEmail, flows, allowed };
