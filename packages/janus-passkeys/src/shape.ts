/**
 * The shape check that stands before the library. A browser response is
 * untrusted JSON: anything that is not the object `toJSON()` produces is
 * `malformed`, without the library seeing it.
 */

import type {
	AuthenticationResponseJSON,
	RegistrationResponseJSON,
} from '@simplewebauthn/server';
import {
	decodeAttestationObject,
	parseAuthenticatorData,
} from '@simplewebauthn/server/helpers';

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `clientDataJSON` must be base64url of a JSON object: the library parses it unguarded. */
function isClientData(value: unknown): boolean {
	if (typeof value !== 'string') return false;
	try {
		return isObject(JSON.parse(Buffer.from(value, 'base64url').toString()));
	} catch {
		return false;
	}
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function bytesOf(value: unknown): Uint8Array<ArrayBuffer> | null {
	return typeof value === 'string' && BASE64URL.test(value)
		? Uint8Array.from(Buffer.from(value, 'base64url'))
		: null;
}

/** Authenticator data the library's own parser reads: rpIdHash, flags, counter, attested data. */
function parses(authData: Uint8Array<ArrayBuffer>): boolean {
	try {
		parseAuthenticatorData(authData);
		return true;
	} catch {
		return false;
	}
}

/** An attestation object that is a CBOR map with `fmt`, `attStmt` and parseable `authData`. */
function isAttestation(value: unknown): boolean {
	const bytes = bytesOf(value);
	if (bytes === null) return false;
	try {
		const decoded: unknown = decodeAttestationObject(bytes);
		if (!(decoded instanceof Map)) return false;
		const authData: unknown = decoded.get('authData');
		return (
			typeof decoded.get('fmt') === 'string' &&
			decoded.get('attStmt') instanceof Map &&
			authData instanceof Uint8Array &&
			parses(Uint8Array.from(authData))
		);
	} catch {
		return false;
	}
}

function isAuthenticatorData(value: unknown): boolean {
	const bytes = bytesOf(value);
	return bytes !== null && parses(bytes);
}

function hasStrings(value: Json, keys: readonly string[]): boolean {
	return keys.every((key) => typeof value[key] === 'string');
}

function isCredential(value: unknown): value is Json & { response: Json } {
	return (
		isObject(value) &&
		hasStrings(value, ['id', 'rawId', 'type']) &&
		isObject(value['response'])
	);
}

export function isRegistrationResponse(
	value: unknown,
): value is RegistrationResponseJSON {
	if (!isCredential(value)) return false;
	const { response } = value;
	if (
		!hasStrings(response, ['clientDataJSON', 'attestationObject']) ||
		!isClientData(response['clientDataJSON']) ||
		!isAttestation(response['attestationObject'])
	) {
		return false;
	}
	const transports = response['transports'];
	return (
		transports === undefined ||
		(Array.isArray(transports) &&
			transports.every((entry) => typeof entry === 'string'))
	);
}

export function isAuthenticationResponse(
	value: unknown,
): value is AuthenticationResponseJSON {
	if (!isCredential(value)) return false;
	const { response } = value;
	if (
		!hasStrings(response, [
			'clientDataJSON',
			'authenticatorData',
			'signature',
		]) ||
		!isClientData(response['clientDataJSON']) ||
		!isAuthenticatorData(response['authenticatorData']) ||
		bytesOf(response['signature']) === null
	) {
		return false;
	}
	const handle = response['userHandle'];
	return handle === undefined || typeof handle === 'string';
}
