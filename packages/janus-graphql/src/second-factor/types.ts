/**
 * The types of the second-factor resolvers: the part of `janus()`'s answer
 * they call, their options, and the resolver map they return.
 */

import type {
	Duration,
	Session,
	SignedIn,
	StepUpByApp,
	StepUpByEmail,
} from '@softistx/janus';
import type { DeviceCookieOptions } from '../device';

/** The user as these resolvers read one. */
export type AnyUser = {
	readonly type: string;
	readonly id: string;
	readonly hasSecondFactor?: boolean;
};

/** A session as `authenticate` answers it for a request that presented one. */
export interface Current {
	readonly via: 'session';
	readonly user: AnyUser;
	readonly session: Session;
	readonly token: string;
	readonly renewed: boolean;
}

/** What a user type answers once `janus()` is given a `secondFactor` (and, for a step-up, an e-mail). */
export interface SecondFactorTypeApi {
	readonly secondFactor: {
		enroll(user: {
			readonly id: string;
		}): Promise<{ readonly secret: string; readonly uri: string }>;
		activate(
			user: { readonly id: string },
			code: string,
		): Promise<{ readonly recoveryCodes: readonly string[] }>;
		regenerateRecoveryCodes(
			user: { readonly id: string },
			code: string,
		): Promise<{ readonly recoveryCodes: readonly string[] }>;
		disable(user: { readonly id: string }): Promise<unknown>;
		confirm(
			challenge: string,
			code: string,
			options?: { readonly device?: string | null },
		): Promise<SignedIn<AnyUser>>;
		recover(
			challenge: string,
			code: string,
			options?: { readonly device?: string | null },
		): Promise<SignedIn<AnyUser> & { readonly recoveryCodesLeft: number }>;
		recoveryCodesLeft(user: { readonly id: string }): Promise<number | null>;
	};
	readonly stepUp?: {
		request(user: {
			readonly id: string;
		}): Promise<StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>>;
		confirm(
			request: Request,
			challenge: string,
			code: string,
		): Promise<Session>;
	};
}

/**
 * What these resolvers call of every `janus()` answer: `authenticate` and the
 * session `cookie`. The second-factor surface is required beside it by
 * {@link SecondFactorSurface}: loosely typed on purpose, the types of your
 * instance narrow its own calls.
 */
export interface SecondFactorAuth {
	authenticate(
		request: Request,
		options?: { readonly type?: string },
	): Promise<Current | null>;
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
}

/**
 * What `auth` must carry besides {@link SecondFactorAuth}: `secondFactor` (and
 * `stepUp`) at its top (one user type; `type` then only limits the fields),
 * or under the named `type` with several.
 */
export type SecondFactorSurface<T extends string> = [T] extends [never]
	? SecondFactorTypeApi
	: SecondFactorTypeApi | { readonly [K in T]: SecondFactorTypeApi };

/** The writes the `guard` hook is asked about. */
export type SecondFactorAction =
	| 'enroll'
	| 'activate'
	| 'regenerateRecoveryCodes'
	| 'disable';

/** What `secondFactorResolvers()` takes. */
export interface SecondFactorResolversOptions<
	A extends SecondFactorAuth = SecondFactorAuth,
	T extends string = string,
> {
	/** What `janus()` answered; its instance needs `secondFactor`. */
	readonly auth: A & SecondFactorSurface<T>;
	/**
	 * The user type that holds the factor. Needed when several user types are
	 * configured (`auth.<type>.secondFactor` is then the surface); it also
	 * limits the fields to that type's users.
	 */
	readonly type?: T;
	/**
	 * Answer the session token in `SecondFactorSignedIn.token` instead of
	 * setting the session cookie, for a backend-for-frontend that keeps the
	 * token in its own cookie. Off by default.
	 */
	readonly answerToken?: boolean;
	/**
	 * Track the device of the sign-in, as a sign-in mutation does: `true`, or
	 * the device cookie's attributes. Needs `janus({ devices })`.
	 */
	readonly device?: DeviceCookieOptions | true;
	/**
	 * The freshness window, a duration with its unit (`'10m'`): your policy.
	 * Given, `enrollSecondFactor`, `activateSecondFactor`,
	 * `regenerateRecoveryCodes` and `disableSecondFactor` refuse a session
	 * that proved who it is longer ago (`STEP_UP_REQUIRED`), and
	 * `sessionConfirmedUntil` and `confirmStepUp` answer when it ends. Not
	 * given: no freshness is asked for here, and no end is answered.
	 */
	readonly freshWithin?: Exclude<Duration, number>;
	/**
	 * Runs before each write of the factor, after the freshness check: throw to
	 * refuse (a role that must keep its factor, a verified e-mail asked
	 * before `enroll`). A thrown `GraphQLError` is answered as it is.
	 */
	readonly guard?: (
		action: SecondFactorAction,
		user: AnyUser,
		ctx: Context,
	) => void | Promise<void>;
	/**
	 * Sends the e-mailed code of a step-up for a user with no active factor
	 * (`issued.email`, `issued.code`). Without it, such a step-up is refused
	 * with a `TypeError`: an application that sends no code can only
	 * step up users who hold a factor.
	 */
	readonly sendStepUpCode?: (
		issued: StepUpByEmail<AnyUser>,
		ctx: Context,
	) => void | Promise<void>;
}

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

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
