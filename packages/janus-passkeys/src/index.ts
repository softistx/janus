/**
 * `@softistx/janus-passkeys` — the WebAuthn verifier `@softistx/janus` calls
 * for passkeys, on `@simplewebauthn/server`.
 *
 * `simpleWebAuthnVerifier()` answers the core's `PasskeyVerifier`. A response
 * that does not verify is a `PasskeyRefusal` with a `reason`, never a throw.
 * This package defines no error class.
 */

export { simpleWebAuthnVerifier } from './verifier';
