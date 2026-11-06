import type { PasskeyRelyingParty } from '@softistx/janus';
import { simpleWebAuthnVerifier } from '../src/verifier';
import {
	type Ceremony,
	ORIGIN,
	RP_ID,
	softwareAuthenticator,
} from './authenticator';

export const verifier = simpleWebAuthnVerifier();

export const challenge = Buffer.from(
	'a-challenge-the-core-made-32-bytes',
).toString('base64url');

export const otherChallenge = Buffer.from('another').toString('base64url');

export const rp: PasskeyRelyingParty = {
	rpId: RP_ID,
	rpName: 'Example',
	origins: [ORIGIN],
	userVerification: 'preferred',
};

/** An authenticator and the stored credential a user would hold for it. */
export async function credentialOf(counter: number) {
	const authenticator = await softwareAuthenticator();
	return {
		authenticator,
		credential: {
			credentialId: authenticator.credentialId,
			publicKey: authenticator.publicKey,
			counter,
			transports: ['internal'],
		},
	};
}

/** Flips one byte of a base64url value, to tamper with a signed field. */
export function tamper(value: string): string {
	const bytes = Buffer.from(value, 'base64url');
	bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 0xff;
	return bytes.toString('base64url');
}

/** Registers a fresh authenticator through the verifier. */
export async function registered(overrides: Partial<Ceremony> = {}) {
	const authenticator = await softwareAuthenticator();
	const response = await authenticator.register({ challenge, ...overrides });
	const result = await verifier.verifyRegistration({
		rp,
		response,
		expectedChallenge: challenge,
	});
	return { authenticator, result };
}
