/** What `simpleWebAuthnVerifier()` accepts and answers, and the mistakes it refuses. */

import type { PasskeyVerifier } from '@softistx/janus';
import { simpleWebAuthnVerifier } from '../../src';

// Must keep compiling: the factory answers the core's port.
const verifier: PasskeyVerifier = simpleWebAuthnVerifier();

// ── 1. An option the factory does not take ─────────────────────────────────
// @ts-expect-error the factory takes no options: the relying party travels with each call
simpleWebAuthnVerifier({ rpId: 'example.com' });

// ── 2. A relying party with an unknown user-verification policy ────────────
void verifier.authenticationOptions({
	rp: {
		rpId: 'example.com',
		rpName: 'x',
		origins: [],
		// @ts-expect-error 'always' is not a user-verification policy
		userVerification: 'always',
	},
	challenge: 'c',
	allow: [],
});

// ── 3. A success read without narrowing the answer ─────────────────────────
const answer = await verifier.verifyAuthentication({
	rp: {
		rpId: 'example.com',
		rpName: 'x',
		origins: [],
		userVerification: 'preferred',
	},
	response: {},
	expectedChallenge: 'c',
	credential: { credentialId: 'a', publicKey: 'b', counter: 0, transports: [] },
});
// @ts-expect-error `counter` exists only once `ok` is checked
void answer.counter;
if (answer.ok) void answer.counter;
