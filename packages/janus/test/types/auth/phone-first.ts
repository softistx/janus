/**
 * A phone-first type's optional e-mail: the e-mail flows on a type that does
 * not name one, an `email` that names an optional field on a type that does
 * not sign numbers up, the lookup by phone on a type with no phone and its
 * answer read before its `null`. Cases 232–235 of the two hundred and
 * forty-four — see `fixtures.ts`. The shapes that must keep compiling are at
 * the end.
 */

import { z } from 'zod';
import { janus } from '../../../src/index';
import { clinic, hasher, phones, store } from './fixtures';

function wiring() {
	// ── 232. An optional e-mail on a type that does not sign numbers up ───
	janus({
		user: z.object({
			phone: z.string().optional(),
			email: z.email().optional(),
		}),
		// @ts-expect-error only a type that signs numbers up has an optional e-mail channel
		email: 'email',
		phone: 'phone',
		store,
		hasher,
	});
}

async function flows() {
	// ── 233. The e-mail flows on a phone type that names no e-mail ────────
	// @ts-expect-error members of this instance name no e-mail: name one with `email`
	await phones.member.signInCode.request('a@b.test');

	// ── 234. findByPhone on a type with no phone ──────────────────────────
	// @ts-expect-error patients of this instance have no phone configured
	await clinic.patient.findByPhone('+237600000001');

	// ── 235. The holder read before its null ──────────────────────────────
	const found = await phones.member.findByPhone('+237600000001');
	// @ts-expect-error nobody may hold the number: check for null first
	void found.id;
}

const phoneFirst = janus({
	users: {
		member: {
			schema: z.object({
				phone: z.string(),
				email: z.email().optional(),
			}),
			phone: { field: 'phone', signUp: true },
			email: 'email',
		},
	},
	store,
	hasher,
});

/** What must keep compiling: the e-mail's three flows and the lookup, beside the phone's. */
async function allowed() {
	const sent = await phoneFirst.member.verifyEmail.send('1');
	const token: string = sent.token;
	const changed = await phoneFirst.member.changeEmail.send('1', 'a@b.test');
	const code = await phoneFirst.member.signInCode.request('a@b.test');
	const byPhone = await phoneFirst.member.phoneCode.request('+237600000001');
	const found = await phoneFirst.member.findByPhone('+237600000001');
	const email: string | undefined = found?.email;
	const proved: boolean | undefined = found?.emailVerified;
	void [token, changed, code, byPhone, email, proved];
}

export const checked = { wiring, flows, allowed };
