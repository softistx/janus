/**
 * The shape check that stands before the library. A browser response is
 * untrusted JSON: anything that is not the object `toJSON()` produces is
 * `malformed`, without the library seeing it.
 */

import type {
	AuthenticationResponseJSON,
	RegistrationResponseJSON,
} from '@simplewebauthn/server';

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
		!isClientData(response['clientDataJSON'])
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
		!isClientData(response['clientDataJSON'])
	) {
		return false;
	}
	const handle = response['userHandle'];
	return handle === undefined || typeof handle === 'string';
}
