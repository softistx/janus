/**
 * One sentinel per pattern of `refusal.ts`: the library's own message, thrown
 * by the library itself where a response can reach it. A bump of
 * `@simplewebauthn/server` that rewords one fails here, loudly, instead of
 * turning a refusal into a thrown error in production.
 */
import { describe, expect, test } from 'bun:test';
import { SimpleWebAuthnError } from '@simplewebauthn/server';
import type { PasskeyRefusalReason } from '@softistx/janus';
import { refusalFor } from './refusal';

const messages: [string, PasskeyRefusalReason][] = [
	[
		'Unexpected authentication response challenge "a", expected "b"',
		'challenge',
	],
	['Unexpected registration response challenge "a", expected "b"', 'challenge'],
	['Unexpected authentication response origin "a", expected "b"', 'origin'],
	['Unexpected registration response origin "a", expected one of: b', 'origin'],
	[
		'Unexpected cross-origin authentication response top origin of "a", expected: b',
		'origin',
	],
	['Unexpected response origin "a", expected one of: b', 'origin'],
	['Unexpected RP ID hash', 'rpId'],
	[
		'User verification required, but user could not be verified',
		'userVerification',
	],
	[
		'User verification was required, but user could not be verified',
		'userVerification',
	],
	['Invalid signature component length 33, expected 32', 'signature'],
	['Unsupported Attestation Format: x', 'unsupported'],
	['Unexpected public key alg "-1", expected one of "-7"', 'unsupported'],
	['Missing credential ID', 'malformed'],
	['Credential ID was not base64url-encoded', 'malformed'],
	['Unexpected credential type x, expected "public-key"', 'malformed'],
	['Credential missing response', 'malformed'],
	['Credential response clientDataJSON was not a string', 'malformed'],
	[
		'Credential response authenticatorData was not a base64url string',
		'malformed',
	],
	['Credential response userHandle was not a string', 'malformed'],
	['Unexpected authentication response type: x', 'malformed'],
	[
		'Unexpected registration response type "x", expected "webauthn.create"',
		'malformed',
	],
	['User not present during authentication', 'malformed'],
	['User presence was required, but user was not present', 'malformed'],
	['Authenticator data was 3 bytes, expected at least 37 bytes', 'malformed'],
	['Leftover bytes detected while parsing authenticator data', 'malformed'],
	['ClientDataJSON tokenBinding was not an object', 'malformed'],
	['Unexpected tokenBinding status x', 'malformed'],
	['No credential ID was provided by authenticator', 'malformed'],
	['No public key was provided by authenticator', 'malformed'],
	['No AAGUID was present during registration', 'malformed'],
	['Credential public key was missing numeric alg', 'malformed'],
	['None attestation had unexpected attestation statement', 'malformed'],
];

describe('refusalFor', () => {
	for (const [message, reason] of messages) {
		test(`"${message}" is ${reason}`, () => {
			expect(refusalFor(new Error(message))).toEqual({ ok: false, reason });
		});
	}

	test('a post-quantum algorithm the runtime lacks is unsupported', () => {
		const error = new SimpleWebAuthnError({
			message: 'x',
			code: 'RUNTIME_NO_PQC_SUPPORT',
		});
		expect(refusalFor(error)).toEqual({ ok: false, reason: 'unsupported' });
	});

	test.each([
		['UNEXPECTED_ORIGIN', 'origin'],
		['UNEXPECTED_RP_ID', 'rpId'],
	] as const)('the 14.1 code %s is %s', (code, reason) => {
		const error = new SimpleWebAuthnError({
			message: 'x',
			code: code as never,
		});
		expect(refusalFor(error)).toEqual({ ok: false, reason });
	});

	test('a misconfigured expected origin or RP ID (BAD_ARGUMENT) is thrown again', () => {
		const error = new SimpleWebAuthnError({
			message: 'x',
			code: 'BAD_ARGUMENT' as never,
		});
		expect(() => refusalFor(error)).toThrow(error);
	});

	test('anything else is thrown again', () => {
		const unknown = new Error('Something nobody listed');
		expect(() => refusalFor(unknown)).toThrow(unknown);
		const type = new TypeError('x.get is not a function');
		expect(() => refusalFor(type)).toThrow(type);
		const code = new SimpleWebAuthnError({
			message: 'x',
			code: 'CERTIFICATE_PATH_VERIFICATION_FAILED',
		});
		expect(() => refusalFor(code)).toThrow(code);
		expect(() => refusalFor('text')).toThrow();
	});
});
