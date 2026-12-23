/**
 * A configuration once resolved: every default applied, every duration in
 * milliseconds — what the core reads, and never the configuration itself.
 */

import type { InvitationEventListener } from '../invitations/events';
import type {
	PasskeyRelyingParty,
	PasskeyVerifier,
} from '../passkeys/verifier';
import type { Sealer } from '../sealing';
import type { ApiKeysConfig } from './api-keys-config';
import type { EmailSignUpCheck } from './email-sign-up-config';
import type { InvitationsConfig } from './invitations-config';
import type { LiveTokens } from './live-tokens';
import type {
	SocialProfile,
	SocialProvider,
	SocialProviderResolver,
	SocialUnverifiedHolder,
} from './social-config';
import type { UserSchema } from './user-type';

/** A user type's `social` block, resolved. */
export interface ResolvedSocial {
	/** The providers named in the configuration; may be empty with a resolver. */
	readonly providers: ReadonlyMap<string, SocialProvider>;
	/** `null` without `resolveProvider`. */
	readonly resolveProvider: SocialProviderResolver | null;
	/** `false` when a stranger may not sign up. */
	readonly signUp: false | ((profile: SocialProfile) => unknown);
	/** `'refuse'` when the configuration names none. */
	readonly unverifiedHolder: 'refuse' | 'replace' | SocialUnverifiedHolder;
	readonly freshWithinMs: number;
}

/** One user type, with every default applied and every duration in milliseconds. */
export interface ResolvedType {
	readonly name: string;
	readonly schema: UserSchema;
	readonly schemaVersion: string;
	readonly password: {
		readonly login: string;
		readonly normalize: (value: string) => string;
		readonly minLength: number;
		readonly requireVerifiedEmail: boolean;
	} | null;
	readonly email: string;
	/** The phone field and whether a new number signs up, or `null`: no phone flows. */
	readonly phone: {
		readonly field: string;
		readonly signUp: boolean;
	} | null;
	/**
	 * Per e-mailed flow, what decides whether an address nobody holds signs up
	 * at confirmation; `null`: it does not, and is sent nothing.
	 */
	readonly emailSignUp: {
		readonly signInCode: EmailSignUpCheck | null;
		readonly magicLink: EmailSignUpCheck | null;
	};
	/** The field `namePrefix` searches. */
	readonly displayName: string;
	readonly lifespanMs: number;
	readonly renewAfterMs: number | null;
	/** `null` without an absolute cap. */
	readonly absoluteMs: number | null;
	/** `null` without `social`. */
	readonly social: ResolvedSocial | null;
}

export interface ResolvedConfig {
	readonly single: boolean;
	readonly types: ReadonlyMap<string, ResolvedType>;
	/**
	 * Every provider name configured in `providers` by any user type. Links are
	 * keyed by (provider, accountId) across the instance, so a resolver may
	 * never answer one of these names, for any type.
	 */
	readonly staticProviderNames: ReadonlySet<string>;
	readonly tokenTtlMs: {
		readonly verifyEmail: number;
		readonly resetPassword: number;
		readonly signInCode: number;
		readonly magicLink: number;
		readonly stepUp: number;
		readonly changeEmail: number;
		readonly socialFlow: number;
		readonly passkeyRegistration: number;
	};
	/** `null` when `signIn.throttle` is `false`. */
	readonly signInThrottle: {
		readonly attempts: number;
		readonly windowMs: number;
	} | null;
	/** `null` when `mail.throttle` is `false`. */
	readonly mailThrottle: {
		readonly attempts: number;
		readonly windowMs: number;
	} | null;
	/** `signInCode.live`, `'latest'` when absent: the codes a request leaves live. */
	readonly signInCodeLive: LiveTokens;
	/** `magicLink.live`, `'latest'` when absent. */
	readonly magicLinkLive: LiveTokens;
	/** `false` when `magicLink.enabled` is `false`. */
	readonly magicLinkEnabled: boolean;
	readonly secondFactor: {
		readonly issuer: string;
		readonly sealer: Sealer;
		readonly challengeTtlMs: number;
		/** `null` when `secondFactor.throttle` is `false`. */
		readonly throttle: {
			readonly attempts: number;
			readonly windowMs: number;
		} | null;
	} | null;
	/** `null` without `passkeys`. */
	readonly passkeys: {
		readonly rp: PasskeyRelyingParty;
		/** The legacy relying parties by `rpId`, each with its own origins; never merged into `rp.origins`. */
		readonly legacy: ReadonlyMap<string, PasskeyRelyingParty>;
		readonly verifier: PasskeyVerifier;
		readonly freshWithinMs: number;
		readonly maxPerUser: number;
		/** Whether a passkey is also a first factor (`passkeys.firstFactor`). */
		readonly firstFactor: boolean;
	} | null;
	/** `null` without `devices`: no sign-in may be given a device. */
	readonly devices: { readonly sealer: Sealer } | null;
	/** `null` without `apiKeys`. */
	readonly apiKeys: {
		readonly prefix: string;
		readonly lifetimesMs: readonly number[];
		/** Whether `lifetimes` lists `'never'`. */
		readonly never: boolean;
		/** `null` without `apiKeys.service`. */
		readonly service: {
			readonly authorize: NonNullable<ApiKeysConfig['service']>['authorize'];
			readonly authorizeSystem?: NonNullable<
				ApiKeysConfig['service']
			>['authorizeSystem'];
			readonly maxActive: number;
			readonly maxGraceMs: number;
		} | null;
		readonly maxActive: number;
		readonly freshWithinMs: number;
		readonly lastUsedEveryMs: number;
		readonly types: ReadonlySet<string>;
		readonly revokeOnPasswordReset: boolean;
	} | null;
	/** `null` without `invitations`. */
	readonly invitations: {
		/** The user types an invitation can be for, in the order listed: at least one. */
		readonly types: readonly [string, ...string[]];
		readonly lifetimeMs: number;
		/** `null` for no limit. */
		readonly maxPending: number | null;
		readonly create: InvitationsConfig['create'];
		readonly beforeAccept: NonNullable<
			InvitationsConfig['beforeAccept']
		> | null;
		readonly onAccepted: InvitationsConfig['onAccepted'];
		readonly events: InvitationEventListener | null;
	} | null;
	readonly cookie: {
		readonly name: string;
		readonly domain: string | null;
		readonly path: string;
		readonly sameSite: 'lax' | 'strict' | 'none';
		readonly secure: boolean;
	};
}
