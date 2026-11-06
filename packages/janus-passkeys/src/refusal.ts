/**
 * Maps what `@simplewebauthn/server` throws on a bad response to a refusal
 * reason. The library signals every failed check with a plain `Error` whose
 * message is the only discriminator, so the table below is the one place that
 * reads messages. A message nobody listed is a response the parser could not
 * read: `malformed`.
 */

import { SimpleWebAuthnError } from '@simplewebauthn/server';
import type { PasskeyRefusal, PasskeyRefusalReason } from '@softistx/janus';

const BY_MESSAGE: readonly (readonly [RegExp, PasskeyRefusalReason])[] = [
	[/^Unexpected (registration|authentication) response challenge/, 'challenge'],
	[/response origin|top origin/, 'origin'],
	[/^Unexpected RP ID hash/, 'rpId'],
	[/^User verification (was )?required/, 'userVerification'],
	[/^Unsupported Attestation Format|^Unexpected public key alg/, 'unsupported'],
];

export function refuse(reason: PasskeyRefusalReason): PasskeyRefusal {
	return { ok: false, reason };
}

/** The refusal for an error the library threw about a response. */
export function refusalFor(error: unknown): PasskeyRefusal {
	if (!(error instanceof Error)) throw error;
	if (error instanceof SimpleWebAuthnError) {
		return refuse(
			error.code === 'RUNTIME_NO_PQC_SUPPORT' ? 'unsupported' : 'signature',
		);
	}
	for (const [pattern, reason] of BY_MESSAGE) {
		if (pattern.test(error.message)) return refuse(reason);
	}
	return refuse('malformed');
}
