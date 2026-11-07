/**
 * The JSON the browser needs. The core made the challenge; this only shapes
 * it. The library takes a string challenge as UTF-8 text, so the challenge is
 * decoded first: what the browser signs is then the base64url string the core
 * stored.
 */

import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
} from '@simplewebauthn/server';
import type { PasskeyVerifier } from '@softistx/janus';
import { fromBase64Url } from './base64url';

type Options = PasskeyVerifier['registrationOptions'];
type Authentication = PasskeyVerifier['authenticationOptions'];

function descriptors(
	list: readonly { credentialId: string; transports: readonly string[] }[],
) {
	return list.map((entry) => ({
		id: entry.credentialId,
		transports: [...entry.transports],
	}));
}

export const registrationOptions: Options = async ({
	rp,
	user,
	challenge,
	exclude,
}) =>
	({
		...(await generateRegistrationOptions({
			rpID: rp.rpId,
			rpName: rp.rpName,
			userName: user.name,
			userDisplayName: user.displayName,
			userID: fromBase64Url(user.handle),
			challenge: fromBase64Url(challenge),
			attestationType: 'none',
			excludeCredentials: descriptors(exclude),
			authenticatorSelection: {
				residentKey: 'preferred',
				userVerification: rp.userVerification,
			},
		})),
	}) as Readonly<Record<string, unknown>>;

export const authenticationOptions: Authentication = async ({
	rp,
	challenge,
	allow,
}) =>
	({
		...(await generateAuthenticationOptions({
			rpID: rp.rpId,
			challenge: fromBase64Url(challenge),
			allowCredentials: descriptors(allow),
			userVerification: rp.userVerification,
		})),
	}) as Readonly<Record<string, unknown>>;
