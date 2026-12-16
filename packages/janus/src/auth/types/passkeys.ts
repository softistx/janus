/**
 * What a user type answers besides once `janus()` is given `passkeys`:
 * registering, listing, renaming and removing the passkeys of a user whose
 * TOTP is active.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { Id } from '../../ids/id';
import type { SecondFactorSignInOptions } from './second-factor';
import type { Authenticated } from './session';
import type { SecondFactorSignedIn, SignedIn, SignInOptions } from './sign-in';
import type { UserRef } from './user';

/**
 * A passkey as application code sees it. **The public key and the counter
 * stay in the store**: nothing a page shows needs them.
 */
export interface Passkey {
	/** The authenticator's credential id, base64url: what `rename` and `remove` name. */
	readonly credentialId: string;
	readonly userId: Id;
	/**
	 * The relying party id of a credential imported from another instance (see
	 * `passkeys.legacyRpIds`). **Absent for a passkey of the instance's own
	 * `passkeys.rpId`**, as on the stored record. The stored user handle is
	 * never exposed.
	 */
	readonly rpId?: string;
	/** The name the user gave it. */
	readonly name: string;
	/** What the authenticator reported at registration (`'internal'`, `'usb'`). */
	readonly transports: readonly string[];
	/** The authenticator model, for an icon or a label. */
	readonly aaguid: string;
	/** Whether the credential may be synced across the user's devices. */
	readonly backupEligible: boolean;
	/** Whether it is synced now. */
	readonly backedUp: boolean;
	readonly createdAt: Date;
	/** When it last answered a challenge, or `null` if it never has. */
	readonly lastUsedAt: Date | null;
}

/** What `passkeys.registrationOptions` answers. */
export interface PasskeyRegistrationOptions {
	/**
	 * The JSON for `navigator.credentials.create({ publicKey })`, as the
	 * verifier shaped it. The challenge inside is `challenge`.
	 */
	readonly options: Readonly<Record<string, unknown>>;
	/**
	 * The challenge, base64url: **keep it with the user** (the page's state, a
	 * short-lived cookie) and give it back to `register` with the browser's
	 * answer. One challenge registers one passkey, once.
	 */
	readonly challenge: string;
	readonly expiresAt: Date;
}

/**
 * What `passkeys.signIn` takes besides the credentials: the options of every
 * sign-in, and a `guard` of your policy.
 */
export interface PasskeySignInOptions<U> extends SignInOptions {
	/**
	 * Runs once the assertion verified and the user is known, **before the
	 * passkey's use is recorded and before any session exists**: throw to
	 * refuse (an e-mail domain that must sign in through SSO). What is thrown
	 * is rethrown as it is; nothing is opened, so no token and no cookie
	 * exist to revoke. It runs after the built-in `USER_INACTIVE` and
	 * `EMAIL_UNVERIFIED` refusals, so only a holder of the passkey reaches it.
	 */
	readonly guard?: (user: U) => void | Promise<void>;
}

/** What `passkeys.signInOptions` answers. */
export interface PasskeySignInChallenge {
	/**
	 * The JSON for `navigator.credentials.get({ publicKey })`, with no
	 * credential named: the browser offers the discoverable passkeys it holds
	 * for the relying party. The challenge inside is `challenge`.
	 */
	readonly options: Readonly<Record<string, unknown>>;
	/**
	 * The challenge, base64url: **keep it with the visitor** (page state, a
	 * short-lived cookie) and give it back to `passkeys.signIn` with the
	 * browser's answer. One challenge is one attempt.
	 */
	readonly challenge: string;
	readonly expiresAt: Date;
}

/**
 * What a user type answers besides, once `janus()` is given `passkeys`.
 *
 * **A passkey is a second factor beside TOTP, never instead of it**, unless
 * `passkeys.firstFactor` is on: nothing is registered for a user whose TOTP
 * is not active, and `signInOptions` and `signIn` refuse with a `TypeError`.
 * A type that holds an e-mail registers a passkey only once it is verified
 * (`EMAIL_UNVERIFIED`): the first proof removes every passkey.
 */
export interface PasskeysApi<U> {
	readonly passkeys: {
		/**
		 * Starts a registration: makes a challenge, stores its hash for the
		 * configured lifetime, and answers the options the browser needs, with
		 * the user's existing passkeys excluded so one authenticator is not
		 * registered twice. `SECOND_FACTOR_NOT_ENROLLED` when the user's TOTP is
		 * not active, `USER_INACTIVE` for an inactive user, `NOT_FOUND` for an
		 * unknown one.
		 */
		registrationOptions(user: UserRef): Promise<PasskeyRegistrationOptions>;
		/**
		 * Finishes a registration: spends `challenge`, has the verifier check
		 * `response` — the browser's JSON, as received — and stores the passkey
		 * under `name` (1 to 100 characters once trimmed). **Fresh**: the
		 * session must have proved who it is within `passkeys.freshWithin`
		 * (`STEP_UP_REQUIRED`). Emits `user.passkeyAdded`.
		 *
		 * `PASSKEY_INVALID` when the response does not verify (`reason` says
		 * why; the challenge is spent) or the name is not acceptable (checked
		 * first, nothing spent). `PASSKEY_TAKEN` when the credential is already
		 * registered. `TOKEN_UNKNOWN`, `TOKEN_SPENT` and `TOKEN_EXPIRED` for the
		 * challenge, and `SECOND_FACTOR_NOT_ENROLLED` when the TOTP went
		 * inactive meanwhile.
		 */
		register(
			current: Authenticated<U>,
			input: {
				readonly challenge: string;
				readonly response: unknown;
				readonly name: string;
			},
		): Promise<Passkey>;
		/** The user's passkeys, oldest first; none when they have none. `NOT_FOUND` for an unknown user. */
		list(user: UserRef): Promise<readonly Passkey[]>;
		/**
		 * Renames one of the user's passkeys. `true` when it was renamed, `false`
		 * for one that is not theirs or not there. `PASSKEY_INVALID` for a name
		 * that is not 1 to 100 characters once trimmed.
		 */
		rename(user: UserRef, credentialId: string, name: string): Promise<boolean>;
		/**
		 * Removes one of the session user's passkeys. **Fresh**, like `register`.
		 * `true` when this call deleted it, `false` for one that is not theirs or
		 * not there. Emits `user.passkeyRemoved` when it did.
		 */
		remove(current: Authenticated<U>, credentialId: string): Promise<boolean>;
	};
}

/**
 * What a user type answers besides, once `janus()` is given `passkeys` with
 * `firstFactor: true` (a literal `true`): the passwordless sign-in. Without
 * the literal the two flows are absent from the type; at run time they refuse
 * with a `TypeError` naming `passkeys.firstFactor`.
 */
export interface PasskeyFirstFactorApi<U> {
	readonly passkeys: {
		/**
		 * Starts a passwordless sign-in: makes a challenge, stores
		 * its hash for `tokens.passkeyRegistration`, and answers the options for
		 * `navigator.credentials.get`, with no credential named. Anyone may call
		 * it: **rate-limit it** where requests enter, as each call stores one
		 * short-lived token.
		 *
		 * `rpId` names the relying party the page asks for: the instance's
		 * `passkeys.rpId` (the default), or one `passkeys.legacyRpIds` lists, for
		 * a passkey imported from another instance and used on its original
		 * origin. **It is the page's host, so it is never trusted**: any other
		 * value is `PASSKEY_INVALID` with `reason: 'rpId'`, nothing issued. The
		 * challenge remembers it, and `signIn` accepts only a credential
		 * registered under that same `rpId`, from that entry's origins.
		 */
		signInOptions(options?: {
			readonly rpId?: string;
		}): Promise<PasskeySignInChallenge>;
		/**
		 * Finishes a passwordless
		 * sign-in: spends `challenge`, finds the passkey `response` — what
		 * `navigator.credentials.get` produced, as received — names, has the
		 * verifier check it **with user verification required**, and opens a
		 * session whose `authenticatedAt` is now. No password and no TOTP code
		 * is asked, whatever the user holds: the passkey, verified on the device,
		 * is the whole proof. A device is given as for `signIn`.
		 *
		 * One attempt per challenge. Everything the visitor can cause — a
		 * credential that is unknown, of another user type or in another store,
		 * a response that does not verify or did not verify the user, a counter
		 * that went backwards (which also emits `user.passkeyCloneSuspected`) —
		 * is `CREDENTIALS_INVALID` with `reason: 'passkey'`. An unknown, spent
		 * or lapsed challenge is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or
		 * `TOKEN_EXPIRED`. Once the assertion verified: `USER_INACTIVE`, and
		 * `EMAIL_UNVERIFIED` with `password.requireVerifiedEmail`.
		 */
		signIn(
			challenge: string,
			response: unknown,
			options?: PasskeySignInOptions<U>,
		): Promise<SignedIn<U>>;
	};
}

/**
 * What a user type answers besides, once `janus()` is given `passkeys` and a
 * `secondFactor`: finishing a sign-in with a passkey.
 */
export interface PasskeySignInApi<U> {
	readonly secondFactor: {
		/**
		 * The `passkeyOptions` of a challenge `signIn` answered, again — for a
		 * front end that kept only the `challenge` (a cookie has 4 KB, and the
		 * options grow with the user's passkeys). **Read-only**: it counts no
		 * attempt and spends nothing, and the options are the same as `signIn`
		 * made, so the assertion built on them is accepted by
		 * `confirmPasskey(challenge, assertion)`.
		 *
		 * An unknown, spent or lapsed challenge is `TOKEN_UNKNOWN`,
		 * `TOKEN_SPENT` or `TOKEN_EXPIRED`; a user who holds no passkey (or
		 * whose second factor was removed) is `SECOND_FACTOR_NOT_ENROLLED`; an
		 * inactive user is `USER_INACTIVE`. A tokens store without the optional
		 * `findToken` is `UNSUPPORTED`.
		 */
		passkeyOptions(
			challenge: string,
		): Promise<Readonly<Record<string, unknown>>>;
		/**
		 * Redeems `signIn`'s challenge with the browser's answer to
		 * `challenge.passkeyOptions` — `assertion`, the JSON
		 * `navigator.credentials.get` produced, as received — and opens the
		 * session.
		 *
		 * It takes the challenge's **five attempts**, the ones `confirm` and
		 * `recover` count: an assertion that does not verify, or names a
		 * passkey that is not the user's, is `CODE_INVALID` with
		 * `attemptsLeft`, and the fifth spends the challenge. An assertion
		 * whose counter went backwards is refused the same way **and** emits
		 * `user.passkeyCloneSuspected`; the passkey stays active. On success
		 * the passkey's counter, `backedUp` and `lastUsedAt` are updated.
		 * An unknown, spent or lapsed challenge is `TOKEN_UNKNOWN`,
		 * `TOKEN_SPENT` or `TOKEN_EXPIRED`. The `device` is given here again,
		 * as for `confirm`, and so is `guard`: it runs once the assertion
		 * verified, before the challenge is spent or a session exists (the
		 * passkey's own use is already recorded).
		 */
		confirmPasskey(
			challenge: string,
			assertion: unknown,
			options?: SecondFactorSignInOptions<U>,
		): Promise<SecondFactorSignedIn<U, 'passkey'>>;
	};
}
