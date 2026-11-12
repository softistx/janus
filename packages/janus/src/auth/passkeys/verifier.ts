/**
 * The seam a WebAuthn library plugs into. **The core does no WebAuthn**: it
 * makes the challenge, stores it, checks the user and the counter rule, and
 * calls a `PasskeyVerifier` (`@softistx/janus-passkeys`, or the application's
 * own) for everything that reads the browser's JSON — the options it needs,
 * and the verification of what it answered.
 *
 * **A browser response that does not verify is an answer, never a throw**:
 * the verifier returns a {@link PasskeyRefusal}. Only an unexpected failure of
 * the library or of the infrastructure throws, and the core lets it
 * propagate. Binary values are base64url strings throughout.
 */

import type { PasskeyRecord } from '../port/types/passkeys';

/** The relying party: this application, as the authenticator is told it. */
export interface PasskeyRelyingParty {
	/** The domain the credentials are scoped to (`example.com`). */
	readonly rpId: string;
	/** The name the browser shows. */
	readonly rpName: string;
	/** The origins a response may come from (`https://app.example.com`). */
	readonly origins: readonly string[];
	readonly userVerification: 'required' | 'preferred' | 'discouraged';
}

/** A credential the browser is told about, to exclude or to allow. */
export interface PasskeyDescriptor {
	readonly credentialId: string;
	readonly transports: readonly string[];
}

/** The user a credential is registered for. */
export interface PasskeyUser {
	/** The user handle, base64url. Opaque: never the e-mail. */
	readonly handle: string;
	readonly name: string;
	readonly displayName: string;
}

/** A verified registration: what the core stores as a {@link PasskeyRecord}. */
export interface PasskeyRegistration {
	readonly ok: true;
	readonly credentialId: PasskeyRecord['credentialId'];
	/** The COSE public key, base64url. */
	readonly publicKey: PasskeyRecord['publicKey'];
	readonly counter: PasskeyRecord['counter'];
	readonly transports: PasskeyRecord['transports'];
	readonly aaguid: PasskeyRecord['aaguid'];
	readonly backupEligible: PasskeyRecord['backupEligible'];
	readonly backedUp: PasskeyRecord['backedUp'];
}

/** A verified assertion. */
export interface PasskeyAssertion {
	readonly ok: true;
	readonly credentialId: PasskeyRecord['credentialId'];
	/** The counter the authenticator reported: the new one to store. */
	readonly counter: number;
	readonly backedUp: boolean;
	/** Whether the authenticator verified the user (PIN, biometrics). */
	readonly userVerified: boolean;
}

/**
 * Why a response was refused. `counterRegression`: the counter went backwards
 * (a stored or new counter of `0` is never one), which suggests a cloned
 * authenticator.
 */
export type PasskeyRefusalReason =
	| 'malformed'
	| 'challenge'
	| 'origin'
	| 'rpId'
	| 'userVerification'
	| 'signature'
	| 'counterRegression'
	| 'unsupported';

export interface PasskeyRefusal {
	readonly ok: false;
	readonly reason: PasskeyRefusalReason;
}

/** The stored credential an assertion is checked against. */
export type PasskeyCredential = Pick<
	PasskeyRecord,
	'credentialId' | 'publicKey' | 'counter' | 'transports'
>;

export interface PasskeyVerifier {
	/** The JSON `navigator.credentials.create` needs, for the given challenge. */
	registrationOptions(input: {
		readonly rp: PasskeyRelyingParty;
		readonly user: PasskeyUser;
		/** Made and stored by the core, base64url. */
		readonly challenge: string;
		readonly exclude: readonly PasskeyDescriptor[];
		/**
		 * `true` when the credential may be the user's only factor (`passkeys.
		 * firstFactor`): it must be **discoverable**, so a sign-in names no user
		 * first, and the authenticator is asked to verify the user. Absent when
		 * the passkey stands beside a TOTP. A verifier written before this field
		 * ignores it and registers non-discoverable credentials, which cannot
		 * sign in.
		 */
		readonly discoverable?: boolean;
	}): Promise<Readonly<Record<string, unknown>>>;

	/** Verifies what `navigator.credentials.create` answered. */
	verifyRegistration(input: {
		readonly rp: PasskeyRelyingParty;
		/** The browser's JSON, as received: not yet trusted. */
		readonly response: unknown;
		readonly expectedChallenge: string;
	}): Promise<PasskeyRegistration | PasskeyRefusal>;

	/**
	 * The JSON `navigator.credentials.get` needs, for the given challenge.
	 * An empty `allow` is a passwordless sign-in: the browser offers whichever
	 * discoverable credential it holds for the relying party.
	 */
	authenticationOptions(input: {
		readonly rp: PasskeyRelyingParty;
		readonly challenge: string;
		readonly allow: readonly PasskeyDescriptor[];
	}): Promise<Readonly<Record<string, unknown>>>;

	/** Verifies what `navigator.credentials.get` answered. */
	verifyAuthentication(input: {
		readonly rp: PasskeyRelyingParty;
		readonly response: unknown;
		readonly expectedChallenge: string;
		readonly credential: PasskeyCredential;
	}): Promise<PasskeyAssertion | PasskeyRefusal>;
}
