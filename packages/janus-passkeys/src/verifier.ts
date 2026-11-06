import type { PasskeyVerifier } from '@softistx/janus';
import { verifyAuthentication } from './authentication';
import { authenticationOptions, registrationOptions } from './options';
import { verifyRegistration } from './registration';

/** A {@link PasskeyVerifier} on `@simplewebauthn/server`. Assembles; does no I/O. */
export function simpleWebAuthnVerifier(): PasskeyVerifier {
	return {
		registrationOptions,
		verifyRegistration,
		authenticationOptions,
		verifyAuthentication,
	};
}
