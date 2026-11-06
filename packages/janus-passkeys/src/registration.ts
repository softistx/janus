import { verifyRegistrationResponse } from '@simplewebauthn/server';
import type { PasskeyVerifier } from '@softistx/janus';
import { refusalFor, refuse } from './refusal';
import { isRegistrationResponse } from './shape';

/**
 * Attestation is `none`: the statement is not verified, so any other format is
 * `unsupported`. The AAGUID is kept for display, never trusted.
 */
export const verifyRegistration: PasskeyVerifier['verifyRegistration'] =
	async ({ rp, response, expectedChallenge }) => {
		if (!isRegistrationResponse(response)) return refuse('malformed');
		try {
			const result = await verifyRegistrationResponse({
				response,
				expectedChallenge,
				expectedOrigin: [...rp.origins],
				expectedRPID: rp.rpId,
				requireUserPresence: true,
				requireUserVerification: rp.userVerification === 'required',
			});
			if (!result.verified) return refuse('signature');
			const { registrationInfo: info } = result;
			if (info.fmt !== 'none') return refuse('unsupported');
			return {
				ok: true,
				credentialId: info.credential.id,
				publicKey: Buffer.from(info.credential.publicKey).toString('base64url'),
				counter: info.credential.counter,
				transports: info.credential.transports ?? [],
				aaguid: info.aaguid,
				backupEligible: info.credentialDeviceType === 'multiDevice',
				backedUp: info.credentialBackedUp,
			};
		} catch (error) {
			return refusalFor(error);
		}
	};
