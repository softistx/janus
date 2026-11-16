/** The `passkeys` block of `janus()`'s configuration. */

import type { Duration } from '../../time/duration';
import type { PasskeyVerifier } from '../passkeys/verifier';

/** What passkeys need: who the relying party is, and the verifier that reads the browser's JSON. */
export interface PasskeysConfig {
	/** The domain credentials are scoped to: `'example.com'`. A host, no scheme, port or path. */
	readonly rpId: string;
	/** The name the browser shows when it asks for a passkey. */
	readonly rpName: string;
	/**
	 * The origins a response may come from: `['https://app.example.com']`.
	 * Each is an `https` origin (`http://localhost`, `http://<name>.localhost` and `http://127.0.0.1`, on any port, too, for development) whose
	 * host is `rpId` or one of its subdomains.
	 */
	readonly origins: readonly [string, ...string[]];
	/**
	 * Origins on **another host** than `rpId` that may also run a ceremony
	 * (WebAuthn Level 3 related origin requests): `['https://app.example.org']`.
	 * Each is a well-formed `https` origin, with no path, on any host
	 * (`http://localhost`, `http://<name>.localhost` and `http://127.0.0.1` for
	 * development). They skip the on-`rpId` check and are accepted beside
	 * `origins` by registration and sign-in. Your application must serve
	 * `/.well-known/webauthn` on the `rpId` host, listing them: the library does not.
	 */
	readonly relatedOrigins?: readonly string[];
	/**
	 * The WebAuthn library behind the port: `simpleWebAuthnVerifier()` from
	 * `@softistx/janus-passkeys`, or your own. The core makes and spends the
	 * challenge; the verifier shapes the options and verifies the response.
	 */
	readonly verifier: PasskeyVerifier;
	/** `'preferred'` when absent. */
	readonly userVerification?: 'required' | 'preferred' | 'discouraged';
	/** How recently the session must have proved who it is to register or remove a passkey. `'10m'` when absent. */
	readonly freshWithin?: Duration;
	/** The passkeys one user may hold, a positive integer. `10` when absent. */
	readonly maxPerUser?: number;
	/**
	 * `true` makes a passkey a **first factor**: a signed-in user with no TOTP
	 * may register one (as a discoverable credential), `passkeys.signInOptions`
	 * and `passkeys.signIn` open a session with it alone — no password, no
	 * code — and disabling the TOTP no longer deletes the passkeys. `false`
	 * when absent: a passkey stays a second factor beside an active TOTP.
	 * With `true`, `secondFactor` (and its sealing keys) is optional: it is
	 * needed only for a TOTP.
	 */
	readonly firstFactor?: boolean;
}
