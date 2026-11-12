/**
 * For your tests: a software WebAuthn authenticator (ES256 on WebCrypto, `none`
 * attestation, the browser's JSON shape) whose responses the verifier accepts,
 * with a knob for each refusal case.
 */
export {
	AAGUID,
	type Ceremony,
	ORIGIN,
	RP_ID,
	type SoftwareAuthenticator,
	softwareAuthenticator,
} from './authenticator';
