/** What `secondFactorResolvers()` takes. */

import type { Duration, StepUpByEmail } from '@softistx/janus';
import type { DeviceCookieOptions } from '../../device';
import type { AnyUser, SecondFactorAuth, SecondFactorSurface } from './surface';

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** The writes the `guard` hook is asked about. */
export type SecondFactorAction =
	| 'enroll'
	| 'activate'
	| 'regenerateRecoveryCodes'
	| 'disable';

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
	 * (`issued.email`, `issued.code`). Without it, `requestStepUp` refuses such
	 * a user with a `TypeError` before issuing anything.
	 */
	readonly sendStepUpCode?: (
		issued: StepUpByEmail<AnyUser>,
		ctx: Context,
	) => void | Promise<void>;
}
