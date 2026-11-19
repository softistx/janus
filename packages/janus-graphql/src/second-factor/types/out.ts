/** The resolver map these resolvers return, and the plain objects the schema's fields read. */

import type { AnyUser, Context } from './index';

type Resolver<Args, Out> = (
	parent: unknown,
	args: Args,
	ctx: Context,
) => Promise<Out>;

/** The resolver map, keyed as `createSchema` expects. */
export interface SecondFactorResolvers {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Query: {
		readonly secondFactor: Resolver<unknown, StatusOut>;
		readonly sessionConfirmedUntil: Resolver<unknown, string | null>;
	};
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Mutation: {
		readonly confirmSecondFactor: Resolver<
			{ readonly challenge: string; readonly code: string },
			SignedInOut
		>;
		readonly recoverSecondFactor: Resolver<
			{ readonly challenge: string; readonly recoveryCode: string },
			SignedInOut
		>;
		readonly enrollSecondFactor: Resolver<
			unknown,
			{ readonly secret: string; readonly uri: string }
		>;
		readonly activateSecondFactor: Resolver<
			{ readonly code: string },
			RecoveryCodesOut
		>;
		readonly regenerateRecoveryCodes: Resolver<
			{ readonly code: string },
			RecoveryCodesOut
		>;
		readonly disableSecondFactor: Resolver<{ readonly code: string }, boolean>;
		readonly requestStepUp: Resolver<unknown, StepUpOut>;
		readonly confirmStepUp: Resolver<
			{ readonly challenge: string; readonly code: string },
			ConfirmedOut
		>;
	};
}

/** The fields to put under your own `Viewer`. */
export interface SecondFactorViewerFields {
	readonly secondFactor: Resolver<unknown, StatusOut>;
	readonly sessionConfirmedUntil: Resolver<unknown, string | null>;
}

export interface StatusOut {
	readonly enabled: boolean;
	readonly recoveryCodesLeft: number | null;
}

export interface RecoveryCodesOut {
	readonly recoveryCodes: readonly string[];
}

export interface StepUpOut {
	readonly via: 'email' | 'secondFactor';
	readonly challenge: string;
	readonly expiresAt: string;
}

export interface ConfirmedOut {
	readonly confirmedAt: string;
	readonly confirmedUntil: string | null;
}

export interface SignedInOut {
	/** For a `user` field of your own on `SecondFactorSignedIn`. */
	readonly user: AnyUser;
	/** The session token with `answerToken`, else null. */
	readonly token: string | null;
	readonly userId: string;
	readonly expiresAt: string;
	readonly newDevice: boolean;
	readonly recoveryCodesLeft: number | null;
	/** `'totp'` after `confirmSecondFactor`, `'recovery'` after `recoverSecondFactor`. */
	readonly method: 'totp' | 'recovery';
}

/** What `secondFactorChallengeOut` reads of the core's `secondFactor` sign-in answer. */
export interface ChallengeIn {
	readonly challenge: string;
	readonly expiresAt: Date;
	readonly methods: readonly string[];
	readonly passkeyOptions?: Readonly<Record<string, unknown>>;
}

export interface ChallengeOut {
	readonly challenge: string;
	readonly expiresAt: string;
	readonly methods: readonly string[];
	readonly passkeyOptions: string | null;
}
