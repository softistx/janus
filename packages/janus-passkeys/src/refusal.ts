/**
 * Maps what `@simplewebauthn/server` throws about a bad browser response to a
 * refusal reason. A `SimpleWebAuthnError` is read by its `code` first (14.1
 * gives the origin and RP ID checks one); the library's other failed checks are
 * plain `Error`s whose message is the only discriminator, so the table below is
 * the one place that reads messages. **Both tables are allowlists**: a code or
 * a message listed here is about the response and becomes a refusal; anything
 * else (a `TypeError`, a `RangeError`, a message nobody listed, an unknown
 * `SimpleWebAuthnError` code such as `BAD_ARGUMENT`) is unexpected and is
 * thrown again. `refusal.messages.spec.ts` pins one code or message per entry,
 * so a library bump that rewords one fails loudly.
 */

import { SimpleWebAuthnError } from '@simplewebauthn/server';
import type { PasskeyRefusal, PasskeyRefusalReason } from '@softistx/janus';

/** `error.code` is read as a string so the table typechecks on 14.0.x and 14.1.x. */
const BY_CODE: ReadonlyMap<string, PasskeyRefusalReason> = new Map([
	['RUNTIME_NO_PQC_SUPPORT', 'unsupported'],
	['UNEXPECTED_ORIGIN', 'origin'],
	['UNEXPECTED_RP_ID', 'rpId'],
]);

const BY_MESSAGE: readonly (readonly [RegExp, PasskeyRefusalReason])[] = [
	[/^Unexpected (registration|authentication) response challenge/, 'challenge'],
	[
		/^Unexpected (registration|authentication) response origin|^Unexpected response origin/,
		'origin',
	],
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
		const reason = BY_CODE.get(String(error.code));
		if (reason !== undefined) return refuse(reason);
		throw error;
	}
	if (error instanceof Error) {
		for (const [pattern, reason] of BY_MESSAGE) {
			if (pattern.test(error.message)) return refuse(reason);
		}
	}
	throw error;
}
