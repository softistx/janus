import {
	type AuthenticatorTransport,
	verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import {
	cose,
	decodeCredentialPublicKey,
} from '@simplewebauthn/server/helpers';
import type { PasskeyVerifier } from '@softistx/janus';
import { fromBase64Url } from './base64url';
import { isDerEcdsaSignature } from './der';
import { refusalFor, refuse } from './refusal';
import { isAuthenticationResponse } from './shape';

/**
 * A counter that does not move forward is a regression, unless either side is
 * `0` (an authenticator without a counter). The library throws on it, with
 * `credential.counter` as its bound: this verifier hands it `0`, and applies
 * the rule itself once the signature has verified, so the refusal is
 * `counterRegression` and never a bad signature in disguise.
 */
function regressed(stored: number, received: number): boolean {
	return received !== 0 && stored !== 0 && received <= stored;
}

/** Bytes of one ECDSA signature component, by COSE curve (P-256, P-384, P-521). */
const COMPONENT_LENGTH: Record<number, number> = { 1: 32, 2: 48, 3: 66 };

export const verifyAuthentication: PasskeyVerifier['verifyAuthentication'] =
	async ({ rp, response, expectedChallenge, credential }) => {
		if (
			!isAuthenticationResponse(response) ||
			response.id !== credential.credentialId
		) {
			return refuse('malformed');
		}
		try {
			const publicKey = fromBase64Url(credential.publicKey);
			// An EC2 key's signature goes through an ASN.1 parser that throws on
			// garbage: the browser's bytes are checked first.
			const key = decodeCredentialPublicKey(publicKey);
			if (
				cose.isCOSEPublicKeyEC2(key) &&
				!isDerEcdsaSignature(
					fromBase64Url(response.response.signature),
					COMPONENT_LENGTH[key.get(cose.COSEKEYS.crv) ?? 0] ?? 32,
				)
			) {
				return refuse('signature');
			}
			const result = await verifyAuthenticationResponse({
				response,
				expectedChallenge,
				expectedOrigin: [...rp.origins],
				expectedRPID: rp.rpId,
				credential: {
					id: credential.credentialId,
					publicKey,
					counter: 0,
					transports: [...credential.transports] as AuthenticatorTransport[],
				},
				requireUserVerification: rp.userVerification === 'required',
			});
			if (!result.verified) return refuse('signature');
			const info = result.authenticationInfo;
			if (regressed(credential.counter, info.newCounter)) {
				return refuse('counterRegression');
			}
			return {
				ok: true,
				credentialId: credential.credentialId,
				// A 0 after a counted history is accepted but never stored: the
				// counter the core records does not go down.
				counter: Math.max(credential.counter, info.newCounter),
				backedUp: info.credentialBackedUp,
				userVerified: info.userVerified,
			};
		} catch (error) {
			return refusalFor(error);
		}
	};
