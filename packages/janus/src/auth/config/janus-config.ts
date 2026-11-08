/**
 * The whole of what `janus()` accepts: the settings every user type shares,
 * and the two forms — one user type, or several.
 */

import type { RelationStore } from '../../permissions/port/types';
import type { Clock } from '../../time/clock';
import type { Duration } from '../../time/duration';
import type { UserEventListener } from '../events';
import type { InvitationEventListener } from '../invitations/events';
import type { ApiKeyStore, InvitationStore, JanusStores } from '../port/types';
import type { SealingKey } from '../sealing';
import type { Invitation } from '../types/invitations';
import type { PasswordHasher } from './hasher';
import type { PasskeysConfig } from './passkeys-config';
import type { UserSchema, UserTypeConfig } from './user-type';

/** The session cookie. Every default is the strict one. */
export interface CookieConfig {
	/** `'janus-session'` when absent. A cookie-name token: no space, no `;`, no `=`. */
	readonly name?: string;
	readonly domain?: string;
	/** `'/'` when absent. */
	readonly path?: string;
	/** `'lax'` when absent. */
	readonly sameSite?: 'lax' | 'strict' | 'none';
	/** `true` when absent. `sameSite: 'none'` requires it. */
	readonly secure?: boolean;
}

interface SharedConfig {
	/** The three stores: `createMemoryStores()`, or an adapter's. */
	readonly store: JanusStores;
	/**
	 * The relation store `permissions()` is given, when the application has
	 * one. Wired here, deleting a user deletes every tuple naming them too — as
	 * a subject, and through no one else's memory of it.
	 */
	readonly relations?: RelationStore;
	/**
	 * Hashes new passwords. **Required as soon as a type signs in with a
	 * password** — there is no silent fallback. `scryptHasher()` runs on Node and
	 * Bun; `bunHasher()` is argon2id, on Bun only.
	 */
	readonly hasher?: PasswordHasher;
	/** Hashers that only verify: those a database was written with before. */
	readonly verifiers?: readonly PasswordHasher[];
	readonly clock?: Clock;
	readonly cookie?: CookieConfig;
	readonly tokens?: {
		/** `'24h'` when absent. */
		readonly verifyEmail?: Duration;
		/** `'1h'` when absent. */
		readonly resetPassword?: Duration;
		/** How long an e-mailed sign-in code waits. `'10m'` when absent. */
		readonly signInCode?: Duration;
		/** How long an e-mailed sign-in link waits. `'15m'` when absent. */
		readonly magicLink?: Duration;
		/** How long a step-up's challenge waits, e-mailed or not. `'10m'` when absent. */
		readonly stepUp?: Duration;
		/** How long the link sent to a new address waits. `'1h'` when absent. */
		readonly changeEmail?: Duration;
		/** How long a social sign-in or link waits for its callback. `'10m'` when absent. */
		readonly socialFlow?: Duration;
		/** How long a passkey registration's challenge waits for the browser. `'5m'` when absent. */
		readonly passkeyRegistration?: Duration;
	};
	/**
	 * How `signIn` answers password guessing. **On by default**: past ten
	 * passwords tried at one login in a 15-minute window, `signIn` answers
	 * `CREDENTIALS_INVALID` with `retryAfter` — the right password included —
	 * until the next window. Nothing locks: the next window signs in.
	 */
	readonly signIn?: SignInConfig;
	/**
	 * How the requests that hand out something to e-mail answer a loop. **On
	 * by default**: past five requests of one flow for one address — or one
	 * user, once signed in — in a 10-minute window, the request answers
	 * `MAIL_THROTTLED` with `retryAfter`, and issues nothing, until the next
	 * window. A refused request spends nothing: the last link or code sent
	 * still works.
	 */
	readonly mail?: MailConfig;
	/**
	 * A TOTP second factor, for every user type with a password. Absent, no
	 * `secondFactor` flows exist and `signIn` answers a session directly.
	 */
	readonly secondFactor?: SecondFactorConfig;
	/**
	 * Passkeys (WebAuthn) as a second factor, beside TOTP: **a passkey is only
	 * ever registered by a user whose TOTP is active**, so this needs
	 * `secondFactor` and a `store.passkeys` slot. Absent, no `passkeys` flows
	 * exist.
	 */
	readonly passkeys?: PasskeysConfig;
	/**
	 * Device tokens, for a notice when a user signs in from a device they had
	 * not signed in from. Absent, no sign-in may be given a `device`, and every
	 * answer's `newDevice` is `false`.
	 */
	readonly devices?: DevicesConfig;
	/**
	 * API keys: personal keys that act as their user where the application
	 * asks for them. Absent, there is no `auth.apiKeys`. **Opt-in**: a key is
	 * accepted only where `authenticate` is told to, never by default.
	 */
	readonly apiKeys?: ApiKeysConfig;
	/**
	 * Invitations: a person is invited into a scope (an organization, a
	 * team) with a role, by a code the application sends them. Absent, there
	 * is no `auth.invitations`. **Opt-in**, with a store of its own.
	 */
	readonly invitations?: InvitationsConfig;
	/**
	 * Called with every user event — `user.created`, `user.emailVerified`,
	 * `user.passwordReset`, `user.passwordChanged`, `user.emailChanged`,
	 * `user.secondFactorEnabled`, `user.secondFactorDisabled`,
	 * `user.recoveryCodesRegenerated`, `user.recoveryCodeUsed`,
	 * `user.newDeviceSignedIn`, `user.avatarChanged`, `user.avatarRemoved`,
	 * `user.socialLinked`, `user.socialUnlinked`, `user.passkeyAdded`,
	 * `user.passkeyRemoved`, `user.passkeyCloneSuspected`, `user.deleted` —
	 * once the write landed, and awaited before the flow answers. Any function will do;
	 * `webhooks({ … })` from `@softistx/janus-webhooks` signs and delivers them.
	 */
	readonly events?: UserEventListener;
}

/** What `signIn` does with password guessing. */
export interface SignInConfig {
	/**
	 * The passwords one login may try per window. `{ attempts: 10, window:
	 * '15m' }` when absent; `false` counts nothing — rate-limit `signIn`
	 * yourself then.
	 */
	readonly throttle?: SignInThrottleConfig | false;
}

/** How many passwords one login may try, and per how long. */
export interface SignInThrottleConfig {
	/** Passwords tried per login and per window, the right one included. `10` when absent. */
	readonly attempts?: number;
	/** How long one window lasts. `'15m'` when absent. */
	readonly window?: Duration;
}

/** What the requests that hand out something to e-mail do with a loop. */
export interface MailConfig {
	/**
	 * The requests one address — or one user — may make per flow and per
	 * window: `magicLink.request`, `signInCode.request` and
	 * `resetPassword.request` per address, `verifyEmail.send` and an e-mailed
	 * `stepUp.request` per user. `{ attempts: 5, window: '10m' }` when absent;
	 * `false` counts nothing — rate-limit those requests yourself then.
	 */
	readonly throttle?: MailThrottleConfig | false;
}

/** How many requests of one flow one address or user may make, and per how long. */
export interface MailThrottleConfig {
	/** Requests per flow, per address or user, and per window. `5` when absent. */
	readonly attempts?: number;
	/**
	 * How long one window lasts. `'10m'` when absent: no longer than the
	 * shortest default token lifetime, so the last link or code sent outlives
	 * the refusal. A window longer than a token's lifetime leaves a gap.
	 */
	readonly window?: Duration;
}

/** What a TOTP second factor needs: a name for the app, and the keys that seal. */
export interface SecondFactorConfig {
	/** Shown in the authenticator app beside the account: your product's name. */
	readonly issuer: string;
	/**
	 * The keys every TOTP secret is sealed with before a store sees it. **The
	 * first seals, every one opens**: to rotate, put the new key first and keep
	 * the old one until no secret is sealed with it.
	 */
	readonly keys: readonly [SealingKey, ...SealingKey[]];
	/** How long `signIn`'s challenge waits for a code. `'5m'` when absent. */
	readonly challenge?: Duration;
}

/**
 * The keys device tokens are signed with. **Nothing is stored**: a device
 * token is the device's id and a keyed hash binding it to the user, kept by
 * the application in a long-lived cookie.
 */
export interface DevicesConfig {
	/**
	 * **The first signs, every one checks**: a token signed with an older key
	 * is known, and answered signed again with the first. A token whose key
	 * is gone is a new device — so **removing a key is the only way to forget
	 * devices**, and it forgets every device it signed.
	 */
	readonly keys: readonly [SealingKey, ...SealingKey[]];
}

/** What API keys need: their store, a token prefix, and the lifetimes a key may have. */
export interface ApiKeysConfig {
	/** `createMemoryApiKeys()`, or an adapter's. */
	readonly store: ApiKeyStore;
	/**
	 * The start of every token, so a leaked key is recognisable: lowercase
	 * letters and digits, starting with a letter, at most 16 characters, ending
	 * in `_` — `'sl_'`.
	 */
	readonly prefix: string;
	/**
	 * The lifetimes a key may be created with — at least `'1d'` each. **There
	 * is no default and no unlimited key**: the user picks one of these.
	 */
	readonly lifetimes: readonly [Duration, ...Duration[]];
	/** The standing keys one user may hold, 1 to 100. `10` when absent. */
	readonly maxActive?: number;
	/** How recently the session must have proved who it is to create a key. `'10m'` when absent. */
	readonly freshWithin?: Duration;
	/** At most one write of `lastUsedAt` per key and per this span. `'1h'` when absent. */
	readonly lastUsedEvery?: Duration;
	/** The user types that may hold keys. Every type when absent. */
	readonly types?: readonly string[];
	/**
	 * Whether `resetPassword.confirm` revokes every key of the user: whoever
	 * had the password may have made keys. `true` when absent; `false` leaves
	 * them. `changePassword` and `signOutEverywhere` never touch keys.
	 */
	readonly revokeOnPasswordReset?: boolean;
}

/** What invitations need: their store, what accepting one makes, and the limits. */
export interface InvitationsConfig {
	/** `createMemoryInvitations()`, or an adapter's. */
	readonly store: InvitationStore;
	/**
	 * The user type an accepted invitation makes or signs in. May be left out
	 * for an instance with one user type; required with several.
	 */
	readonly type?: string;
	/** How long a code is good for, from issue or resend. `'7d'` when absent. */
	readonly lifetime?: Duration;
	/**
	 * The pending invitations one scope may hold that have not lapsed, 1 to
	 * 10000. Absent, no limit: the application limits what it can see.
	 */
	readonly maxPending?: number;
	/**
	 * The fields of the user an invitation makes, read from the invitation
	 * (its address, name and role). Called when an invitation is accepted by
	 * somebody who has no account.
	 */
	readonly create: (
		invitation: Invitation,
	) => Record<string, unknown> | Promise<Record<string, unknown>>;
	/**
	 * Called once the invitee is a user, with the invitation and who they are —
	 * where the application adds them to the scope with the role. If it
	 * throws, the invitation is released and can be accepted again.
	 */
	readonly onAccepted: (accepted: {
		readonly invitation: Invitation;
		readonly user: { readonly id: string; readonly type: string };
	}) => void | Promise<void>;
	/**
	 * Called with every invitation event — `invitation.issued`,
	 * `invitation.resent`, `invitation.revoked` — once the write landed, and
	 * awaited. **Never carries the address or the code.** A listener that
	 * throws fails nothing: a `JANUS_EVENT_FAILED` warning names the event.
	 */
	readonly events?: InvitationEventListener;
}

/** An application with one user type: `user` is its schema. */
export interface SingleTypeConfig
	extends SharedConfig,
		Omit<UserTypeConfig, 'schema'> {
	readonly user: UserSchema;
	readonly users?: never;
}

/** An application with several user types — patients and staff. */
export interface MultiTypeConfig extends SharedConfig {
	readonly users: { readonly [type: string]: UserTypeConfig };
	readonly user?: never;
	readonly password?: never;
	readonly email?: never;
	readonly session?: never;
	readonly schemaVersion?: never;
}

export type JanusConfig = SingleTypeConfig | MultiTypeConfig;
