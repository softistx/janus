/**
 * The second factor: a schema declaring its field, flows without keys, a
 * session read before narrowing, a factor on a type with no password, a
 * confirmation without its code, an activation read as the user, a recovery
 * without its code, a regeneration without its code, the codes left read
 * without their `null`. Cases 21–28, 35–38 and 163 of the two hundred and twenty-three — see
 * `fixtures.ts`; case 30, a code that may still ask for the factor, is in
 * `sign-in-codes.ts`.
 */

import { z } from 'zod';
import { janus, parseSealingKeys } from '../../../src/index';
import { hasher, one, Patient, store, twoFactor } from './fixtures';

// ── What janus() is given ────────────────────────────────────────────────────
async function configuring() {
	// ── 21. A schema declaring what janus sets ────────────────────────────
	janus({
		// @ts-expect-error hasSecondFactor is janus's own field
		user: z.object({ email: z.email(), hasSecondFactor: z.boolean() }),
		password: { login: 'email' },
		store,
		hasher,
	});

	// ── 22. A second factor janus() was not given keys for ────────────────
	// @ts-expect-error no secondFactor in the configuration, so no flows
	await one.secondFactor.enroll('0190e3b4-0000-7000-8000-000000000000');

	// ── 26. No key to seal with ───────────────────────────────────────────
	janus({
		user: Patient,
		password: { login: 'email' },
		store,
		hasher,
		// @ts-expect-error the first key seals: there must be one
		secondFactor: { issuer: 'Clinic', keys: [] },
	});

	// ── 163. The keys parsed from one variable are what secondFactor takes ─
	const parsed = parseSealingKeys(process.env['TOTP_KEYS'] ?? '', {
		refuse: ['dev'],
		where: 'TOTP_KEYS',
	});
	janus({
		user: Patient,
		password: { login: 'email' },
		store,
		hasher,
		secondFactor: { issuer: 'Clinic', keys: parsed },
	});
	// Non-empty: the first key is there without a check.
	const first: string = parsed[0].id;
	void first;
	// @ts-expect-error a string, not a list of keys
	parseSealingKeys(['a:b']);
}

// ── Signing in when a code may be asked for ──────────────────────────────────
async function signingIn() {
	// ── 23. A session read off a sign-in that may have asked for a code ───
	const result = await twoFactor.patient.signIn({
		email: 'a@b.test',
		password: 'p',
	});
	// @ts-expect-error narrow on status first: a challenge has no token
	void result.token;

	// ── 25. Confirming a challenge without the code ───────────────────────
	// @ts-expect-error the code is what the challenge waits for
	await twoFactor.patient.secondFactor.confirm('challenge');

	// ── 28. A second factor that may be on, read as if it were off ────────
	const maybe = janus({
		user: Patient,
		password: { login: 'email' },
		store,
		hasher,
		...(process.env['TOTP_KEY'] === undefined
			? {}
			: {
					secondFactor: {
						issuer: 'Clinic',
						keys: [{ id: 'k1', key: process.env['TOTP_KEY'] }] as const,
					},
				}),
	});
	const perhaps = await maybe.signIn({ email: 'a@b.test', password: 'p' });
	// @ts-expect-error it may be on at run time: narrow on status first
	void perhaps.token;
}

// ── Turning the factor on ────────────────────────────────────────────────────
async function enrolling() {
	// ── 24. A second factor on a type with an e-mail and no password ──────
	// The e-mail is the account name: a guest has one.
	await twoFactor.guest.secondFactor.enroll(
		'0190e3b4-0000-7000-8000-000000000000',
	);

	// A type with neither a password nor an e-mail has no account name.
	const kiosks = janus({
		users: { kiosk: { schema: z.object({ serial: z.string() }) } },
		store,
		hasher,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: 'a'.repeat(43) }],
		},
	});
	// @ts-expect-error a kiosk has no e-mail, so no second factor
	await kiosks.kiosk.secondFactor.enroll(
		'0190e3b4-0000-7000-8000-000000000000',
	);

	// ── 27. Activating without the first code ─────────────────────────────
	// @ts-expect-error the code proves the app holds the secret
	await twoFactor.patient.secondFactor.activate(
		'0190e3b4-0000-7000-8000-000000000000',
	);

	// ── 35. An activation read as the user it answered before 0.10 ────────
	// Its recovery codes are shown once: an answer read as the user would
	// drop them unseen.
	const activated = await twoFactor.patient.secondFactor.activate(
		'0190e3b4-0000-7000-8000-000000000000',
		'123456',
	);
	// @ts-expect-error the user is activated.user, beside its recoveryCodes
	void activated.hasSecondFactor;
}

// ── The recovery codes ───────────────────────────────────────────────────────
async function recovering() {
	// ── 36. Recovering a sign-in without the recovery code ────────────────
	// @ts-expect-error the recovery code is what the challenge waits for
	await twoFactor.patient.secondFactor.recover('challenge');

	// ── 37. Regenerating recovery codes as if it were disable ─────────────
	await twoFactor.patient.secondFactor.regenerateRecoveryCodes(
		'0190e3b4-0000-7000-8000-000000000000',
		// @ts-expect-error a fresh code from the app is what regenerating takes
		{ ifVersion: 1 },
	);

	// ── 38. The recovery codes left, read as a count without the factor ────
	// A user with no active factor has no codes to count: that is null, not 0.
	// @ts-expect-error null when the factor is off: check it before counting
	const left: number = await twoFactor.patient.secondFactor.recoveryCodesLeft(
		'0190e3b4-0000-7000-8000-000000000000',
	);
	void left;
}

// ── And the shapes that MUST keep compiling ─────────────────────────────────
async function recoveryCodes() {
	const { user, recoveryCodes: shown } =
		await twoFactor.patient.secondFactor.activate(
			'0190e3b4-0000-7000-8000-000000000000',
			'123456',
		);
	const again = await twoFactor.patient.secondFactor.regenerateRecoveryCodes(
		user,
		'654321',
		{ ifVersion: user.version },
	);
	const signedIn = await twoFactor.patient.secondFactor.recover(
		'challenge',
		again.recoveryCodes[0] ?? '',
	);
	const left: number = signedIn.recoveryCodesLeft;
	const birthDate: string = signedIn.user.birthDate;
	const codes: readonly string[] = shown;
	const spent = await twoFactor.patient.secondFactor.spendRecoveryCode(
		user,
		codes[0] ?? '',
		{ ifVersion: user.version },
	);
	const spentLeft: number = spent.recoveryCodesLeft;
	const spentBirthDate: string = spent.user.birthDate;
	const stillLeft: number | null =
		await twoFactor.patient.secondFactor.recoveryCodesLeft(user);
	const run = await twoFactor.patient.secondFactor.reseal({
		batch: 10,
		after: null,
	});
	const next: string | null = run.nextCursor;
	const reseals: number = (await twoFactor.patient.secondFactor.reseal())
		.resealed;
	// @ts-expect-error batch is a number
	await twoFactor.patient.secondFactor.reseal({ batch: '10' });
	void [
		next,
		reseals,
		left,
		birthDate,
		codes,
		stillLeft,
		signedIn.token,
		spentLeft,
		spentBirthDate,
	];
}

export const checked = {
	configuring,
	signingIn,
	enrolling,
	recovering,
	allowed: [recoveryCodes],
};
