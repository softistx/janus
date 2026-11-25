/**
 * Passkeys: the block without a TOTP or without a store slot, a relying party
 * the types can already see is wrong, no `auth.passkeys` without the block, a
 * key principal that is never fresh, and what a passkey never shows. Cases
 * 119–128, 133–138 and 172–175, 212 and 213 of the two hundred and twenty-three — see `fixtures.ts`. The shapes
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
import { hasher, one, request, twoFactor } from './fixtures';

const id = '0192b3a4-0000-7000-8000-000000000001';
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

	// ── 133. Confirming a sign-in by passkey without the passkeys block ───
	// @ts-expect-error twoFactor was given no `passkeys`: there is no confirmPasskey
	await twoFactor.patient.secondFactor.confirmPasskey('challenge', {});

	// ── 134. A passkey step-up without the passkeys block ─────────────────
	// @ts-expect-error twoFactor was given no `passkeys`: there is no via 'passkey'
	await twoFactor.patient.stepUp.request(id, { via: 'passkey' });

	// ── 135. Confirming a passkey step-up without the passkeys block ──────
	// @ts-expect-error twoFactor was given no `passkeys`: there is no stepUp.confirmPasskey
	await twoFactor.patient.stepUp.confirmPasskey(request, 'challenge', {});

	// ── 136. A passkey sign-in with no assertion ──────────────────────────
	// @ts-expect-error the browser's answer is required: pass it after the challenge
	await withPasskeys.secondFactor.confirmPasskey('challenge');

	// ── 137. A step-up via a method that does not exist ───────────────────
	// @ts-expect-error 'sms' is not a way to request a step-up
	await withPasskeys.stepUp.request(id, { via: 'sms' });

	// ── 138. A code read off a step-up by passkey ─────────────────────────
	const byPasskey = await withPasskeys.stepUp.request(id, { via: 'passkey' });
	// @ts-expect-error nothing is sent for a passkey: there is no code
	void byPasskey.code;

	// ── 212. Re-reading the options without the passkeys block ────────────
	// @ts-expect-error twoFactor was given no `passkeys`: there is no passkeyOptions
	await twoFactor.patient.secondFactor.passkeyOptions('challenge');

	// ── 213. Re-reading the options with no challenge ─────────────────────
	// @ts-expect-error the challenge is required: pass the one signIn answered
	await withPasskeys.secondFactor.passkeyOptions();

	// ── 127. A registration with no name ──────────────────────────────────
	// @ts-expect-error name is required: the user names the passkey
	await withPasskeys.passkeys.register(current, {
		challenge: 'c',
		response: {},
	});

	// ── 172. A first factor that is neither true nor false ────────────────
	janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		// @ts-expect-error firstFactor is true or false, not a word
		passkeys: { ...relyingParty, firstFactor: 'yes' },
	});

	const firstFactor = janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: { ...relyingParty, firstFactor: true },
	});

	// First-factor passkeys alone: no secondFactor, and no sealing key.
	const passkeysOnly = janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		passkeys: { ...relyingParty, firstFactor: true },
	});
	await passkeysOnly.passkeys.signInOptions();

	// ── 173. A first-factor sign-in with no assertion ─────────────────────
	// @ts-expect-error the browser's answer is required: pass it after the challenge
	await firstFactor.passkeys.signIn('challenge');

	// ── 174. A first-factor sign-in with a challenge that is not a string ─
	// @ts-expect-error the challenge is the string signInOptions answered
	await firstFactor.passkeys.signIn(42, { anything: true });

	// ── 175. Passwordless options without firstFactor: true ───────────────
	// @ts-expect-error without firstFactor: true, the passwordless sign-in is not on the type
	await withPasskeys.passkeys.signInOptions();

	// ── 175b. A sign-in guard that is not a function ──────────────────────
	await firstFactor.passkeys.signIn(
		'challenge',
		{ anything: true },
		// @ts-expect-error the guard is a function of the user: `guard: (user) => { … }`
		{ guard: 'no' },
	);
}

/** What must keep compiling: no refusal lives below. */
async function allowedPasskeys() {
	// The guard reads the typed user and may be async.
	const guarded = janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: { ...relyingParty, firstFactor: true },
	});
	await guarded.passkeys.signIn(
		'challenge',
		{ anything: true },
		{ guard: async (user) => void user.email },
	);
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

	// A sign-in answered by a passkey, from the challenge's own options.
	const result = await withPasskeys.signIn({
		email: 'a@b.test',
		password: 'x',
	});
	if (result.status === 'secondFactor') {
		const methods: readonly ('totp' | 'passkey')[] = result.methods;
		const options: Readonly<Record<string, unknown>> | undefined =
			result.passkeyOptions;
		const signedIn = await withPasskeys.secondFactor.confirmPasskey(
			result.challenge,
			{ whatever: 'the browser sent' },
			{ device: null },
		);
		const token: string = signedIn.token;
		void [methods, options, token];
	}

	// A step-up by passkey, beside the existing kinds.
	const issuedByPasskey = await withPasskeys.stepUp.request(id, {
		via: 'passkey',
	});
	const stepUpOptions: Readonly<Record<string, unknown>> =
		issuedByPasskey.options;
	const stepped = await withPasskeys.stepUp.confirmPasskey(
		request,
		issuedByPasskey.challenge,
		{ anything: true },
	);
	const either = await withPasskeys.stepUp.request(id);
	if (either.via === 'email') void either.code;
	void [stepUpOptions, stepped.authenticatedAt];

	// A passkey as a first factor: the two sign-in flows exist only with the literal.
	const firstFactor = janus({
		user: User,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor,
		passkeys: { ...relyingParty, firstFactor: true },
	});
	const started = await firstFactor.passkeys.signInOptions();
	const opened = await firstFactor.passkeys.signIn(
		started.challenge,
		{ anything: true },
		{ device: 'Laptop' },
	);
	void [started.options, started.expiresAt, opened.session];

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
