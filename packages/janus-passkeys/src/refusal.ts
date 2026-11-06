/**
 * Maps what `@simplewebauthn/server` throws about a bad browser response to a
 * refusal reason. The library signals every failed check with a plain `Error`
 * whose message is the only discriminator, so the table below is the one place
 * that reads messages, and **it is an allowlist**: a message listed here is
 * about the response and becomes a refusal; anything else (a `TypeError`, a
 * `RangeError`, a message nobody listed, an unknown `SimpleWebAuthnError`
 * code) is unexpected and is thrown again. `refusal.spec.ts` pins one message
 * per pattern, so a library bump that rewords one fails loudly.
 */

import { SimpleWebAuthnError } from '@simplewebauthn/server';
import type { PasskeyRefusal, PasskeyRefusalReason } from '@softistx/janus';

const BY_MESSAGE: readonly (readonly [RegExp, PasskeyRefusalReason])[] = [
	[/^Unexpected (registration|authentication) response challenge/, 'challenge'],
	[/^Unexpected (registration|authentication) response origin/, 'origin'],
	[/top origin/, 'origin'],
	[/^Unexpected RP ID hash/, 'rpId'],
	[/^User verification (was )?required/, 'userVerification'],
	[/^Invalid signature component length/, 'signature'],
	[/^Unsupported Attestation Format|^Unexpected public key alg/, 'unsupported'],
	[
		/^Missing credential ID|^Credential ID was not base64url-encoded|^Unexpected credential type|^Credential missing response|^Credential response \w+ was not (a string|a base64url string)|^Unexpected (registration|authentication) response type|^User (presence was required, but user was not present|not present during authentication)|^Authenticator data was \d+ bytes|^Leftover bytes detected|[tT]okenBinding|^No (credential ID|public key|AAGUID)|^Credential public key was missing numeric alg|^None attestation had unexpected attestation statement/,
		'malformed',
	],
];

export function refuse(reason: PasskeyRefusalReason): PasskeyRefusal {
	return { ok: false, reason };
}

/** The refusal for an error the library threw about a response, or the error again. */
export function refusalFor(error: unknown): PasskeyRefusal {
	if (error instanceof SimpleWebAuthnError) {
		if (error.code === 'RUNTIME_NO_PQC_SUPPORT') return refuse('unsupported');
		throw error;
	}
	if (error instanceof Error) {
		for (const [pattern, reason] of BY_MESSAGE) {
			if (pattern.test(error.message)) return refuse(reason);
		}
	}
	throw error;
}
