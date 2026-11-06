/**
 * Passkeys: the block without a TOTP or without a store slot, a relying party
 * the types can already see is wrong, no `auth.passkeys` without the block, a
 * key principal that is never fresh, and what a passkey never shows. Cases
 * 119–128 of the one hundred and thirty-two — see `fixtures.ts`. The shapes
 * that must keep compiling are at the end.
 */

import { z } from 'zod';
import {
	createMemoryStores,
	type JanusStores,
	janus,
	type KeyAuthenticated,
	type Passkey,
} from '../../../src/index';
import { fakeVerifier } from '../../passkeys';
import { hasher, one, request } from './fixtures';

const { verifier } = fakeVerifier();
const User = z.object({ email: z.email(), name: z.string() });
const relyingParty = {
	rpId: 'example.test',
	rpName: 'Clinic',
	origins: ['https://app.example.test'],
	verifier,
} as const;
const secondFactor = {
	issuer: 'Clinic',
	keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
} as const;
const store = createMemoryStores();
/** A store whose type has no `passkeys` slot at all. */
declare const bare: Pick<JanusStores, 'users' | 'sessions' | 'tokens'>;

const withPasskeys = janus({
	user: User,
	password: { login: 'email' },
	store,
	hasher,
	secondFactor,
	passkeys: relyingParty,
});

/** A key principal, as `authenticate(request, { apiKey: true })` answers one. */
declare const key: KeyAuthenticated<{
	readonly id: string;
	readonly type: 'user';
}>;

async function passkeyMistakes() {
	// ── 119. Passkeys without a TOTP ──────────────────────────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		// @ts-expect-error a passkey is only registered beside an active TOTP: secondFactor is missing
		passkeys: relyingParty,
	});

	// ── 120. Passkeys over a store with no passkeys slot ──────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store: bare,
		hasher,
		secondFactor,
		// @ts-expect-error the store given has no passkeys slot
		passkeys: relyingParty,
	});

	// ── 121. No origin ────────────────────────────────────────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: {
			...relyingParty,
			// @ts-expect-error at least one origin: a response from nowhere verifies nothing
			origins: [],
		},
	});

	// ── 122. A userVerification outside the three ─────────────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: {
			...relyingParty,
			// @ts-expect-error 'always' is not a WebAuthn userVerification
			userVerification: 'always',
		},
	});

	// ── 123. A verifier that is not a PasskeyVerifier ─────────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: {
			...relyingParty,
			// @ts-expect-error verifyRegistration, authenticationOptions and verifyAuthentication are missing
			verifier: { registrationOptions: verifier.registrationOptions },
		},
	});

	// ── 124. Passkeys on an instance without the block ────────────────────
	// @ts-expect-error no `passkeys` block, no `auth.passkeys`
	void one.passkeys;

	const current = await withPasskeys.authenticate(request);
	if (current === null) return;

	// ── 125. A key principal registering a passkey ────────────────────────
	// @ts-expect-error a key is never fresh: only a session registers a passkey
	await withPasskeys.passkeys.register(key, {
		challenge: 'c',
		response: {},
		name: 'Laptop',
	});

	// ── 126. The public key read off a passkey ────────────────────────────
	const [first] = await withPasskeys.passkeys.list(current.user);
	// @ts-expect-error a passkey never shows its public key or its counter
	void first?.publicKey;

	// ── 128. A cap that is not a number ───────────────────────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: {
			...relyingParty,
			// @ts-expect-error maxPerUser is a number
			maxPerUser: '10',
		},
	});

	// ── 127. A registration with no name ──────────────────────────────────
	// @ts-expect-error name is required: the user names the passkey
	await withPasskeys.passkeys.register(current, {
		challenge: 'c',
		response: {},
	});
}

/** What must keep compiling: no refusal lives below. */
async function allowedPasskeys() {
	const current = await withPasskeys.authenticate(request);
	if (current === null) return;

	const issued = await withPasskeys.passkeys.registrationOptions(current.user);
	const options: Readonly<Record<string, unknown>> = issued.options;
	const challenge: string = issued.challenge;
	const expiresAt: Date = issued.expiresAt;
	const passkey: Passkey = await withPasskeys.passkeys.register(current, {
		challenge,
		response: { anything: 'the browser sent' },
		name: 'Laptop',
	});
	const listed: readonly Passkey[] = await withPasskeys.passkeys.list(
		current.user,
	);
	const renamed: boolean = await withPasskeys.passkeys.rename(
		current.user.id,
		passkey.credentialId,
		'Work',
	);
	const removed: boolean = await withPasskeys.passkeys.remove(
		current,
		passkey.credentialId,
	);
	void [options, expiresAt, listed, renamed, removed];

	// Every optional field, and a userVerification of the three.
	janus({
		users: { staff: { schema: User, password: { login: 'email' } } },
		store,
		hasher,
		secondFactor,
		passkeys: {
			...relyingParty,
			userVerification: 'required',
			freshWithin: '1h',
			maxPerUser: 3,
		},
		tokens: { passkeyRegistration: '2m' },
	});
}

export { allowedPasskeys, passkeyMistakes };
