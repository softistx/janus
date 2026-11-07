/**
 * The WebAuthn challenge of a sign-in or a step-up: **an HMAC of the token's
 * secret, and stored nowhere**. The visitor holds the secret (`challenge`)
 * and the page holds the options made from the HMAC; `confirmPasskey` derives
 * it again from the secret it is given. A key derived per purpose
 * (`../derived-keys.ts`), so the challenge of a sign-in is never the one of
 * a step-up, and the browser — which sees only the HMAC — learns nothing of
 * the secret.
 *
 * The key is the sealing keys' first: a rotation between the options and the
 * assertion (the challenge lives five minutes) refuses that assertion, and
 * the user asks again.
 */

import { derivedKey, keyedHash } from '../derived-keys';
import type { Sealer } from '../sealing';

/** What the challenge is for. Each purpose has a key of its own. */
export type AssertionPurpose = 'secondFactor' | 'stepUp';

/**
 * Named after what each protects, and kept: renamed, every challenge in
 * progress would stop matching.
 */
const PURPOSES: Readonly<Record<AssertionPurpose, string>> = {
	secondFactor: 'janus/passkeys/second-factor-challenge/v1',
	stepUp: 'janus/passkeys/step-up-challenge/v1',
};

/** The WebAuthn challenge (base64url) for the token whose secret is `secret`. */
export function assertionChallenge(
	sealer: Sealer,
	purpose: AssertionPurpose,
	secret: string,
): string {
	// The first key is always held: resolveSealer names it from the keys.
	const key = derivedKey(sealer, PURPOSES[purpose]) as Buffer;
	return keyedHash(key, [secret]).toString('base64url');
}
