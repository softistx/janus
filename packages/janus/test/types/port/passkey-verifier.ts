/**
 * The `PasskeyVerifier` port: its answers are a union to narrow, a refusal
 * names one of a closed set of reasons, and nothing is `snake_case`.
 */

import type {
	PasskeyAssertion,
	PasskeyRefusal,
	PasskeyRefusalReason,
	PasskeyRegistration,
	PasskeyVerifier,
} from '../../../src';

declare const verifier: PasskeyVerifier;
declare const rp: Parameters<PasskeyVerifier['registrationOptions']>[0]['rp'];
declare const registration: PasskeyRegistration | PasskeyRefusal;
declare const assertion: PasskeyAssertion | PasskeyRefusal;

// The answer narrows on `ok`.
if (registration.ok) {
	const key: string = registration.publicKey;
	const eligible: boolean = registration.backupEligible;
	void [key, eligible];
} else {
	const reason: PasskeyRefusalReason = registration.reason;
	void reason;
}
if (assertion.ok) {
	const next: number = assertion.counter;
	const verified: boolean = assertion.userVerified;
	void [next, verified];
}

// ── 1. A refusal reason outside the closed set ─────────────────────────────
const unknownReason: PasskeyRefusal = {
	ok: false,
	// @ts-expect-error 'expired' is not a refusal reason
	reason: 'expired',
};

// ── 2. A success read without narrowing ────────────────────────────────────
// @ts-expect-error `publicKey` is absent from a refusal
const unnarrowed: string = registration.publicKey;

// ── 3. A verifier missing a method ─────────────────────────────────────────
// @ts-expect-error verifyAuthentication is missing
const partial: PasskeyVerifier = {
	registrationOptions: verifier.registrationOptions,
	verifyRegistration: verifier.verifyRegistration,
	authenticationOptions: verifier.authenticationOptions,
};

// ── 4. A verifier that throws a refusal's job: answering nothing ───────────
const silent: PasskeyVerifier = {
	...verifier,
	// @ts-expect-error a verification answers a registration or a refusal
	verifyRegistration: async () => {},
};

// ── 5. A user-verification policy outside the three ────────────────────────
void verifier.authenticationOptions({
	// @ts-expect-error 'always' is not a user-verification policy
	rp: { ...rp, userVerification: 'always' },
	challenge: 'c',
	allow: [],
});

// ── 6. The credential an assertion is checked against needs its key ────────
void verifier.verifyAuthentication({
	rp,
	response: {},
	expectedChallenge: 'c',
	// @ts-expect-error `publicKey` is missing
	credential: { credentialId: 'x', counter: 0, transports: [] },
});

void [unknownReason, unnarrowed, partial, silent];
