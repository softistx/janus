/**
 * The resolvers of the second-factor SDL: two `Query` fields and eight
 * `Mutation` fields. A completed sign-in sets the session cookie and the
 * device cookie through `useJanus()`'s `onResponse`, as a renewed session is.
 */

import type {
	Context,
	SecondFactorAuth,
	SecondFactorResolvers,
	SecondFactorResolversOptions,
	SecondFactorViewerFields,
} from '../types';
import { depsOf } from './deps';
import { confirmSecondFactor, recoverSecondFactor } from './sign-in';
import { sessionConfirmedUntil, status } from './status';
import { confirmStepUp, requestStepUp } from './step-up';
import {
	activateSecondFactor,
	disableSecondFactor,
	enrollSecondFactor,
	regenerateRecoveryCodes,
} from './writes';

/**
 * The resolvers of the second-factor SDL. A refusal of the core —
 * `CODE_INVALID`, `TOKEN_UNKNOWN`, `SECOND_FACTOR_ACTIVE`,
 * `SECOND_FACTOR_NOT_ENROLLED`, `STEP_UP_REQUIRED`… — is rethrown as its
 * `GraphQLError`, so `janusMaskError()` answers its code and status. Needs
 * `useJanus()` for the directives and to set the cookies of a completed
 * sign-in. Throws a `TypeError` at wiring when `auth` (or `auth[type]`)
 * carries no `secondFactor` surface (with `auth` a function: on the request
 * that gets such an instance), or `freshWithin` is not a duration
 * string.
 *
 * The writes and `requestStepUp` need a session: an API key (under
 * `useJanus({ apiKey: true })`) is `UNAUTHENTICATED` there.
 *
 * ```ts
 * const resolvers = mergeResolvers([secondFactorResolvers({ auth, freshWithin: '10m' }), mine]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function secondFactorResolvers<
	A extends SecondFactorAuth,
	const T extends string = never,
	Ctx = Context,
>(options: SecondFactorResolversOptions<A, T, Ctx>): SecondFactorResolvers {
	const source = depsOf(options);
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			secondFactor: status(source),
			sessionConfirmedUntil: sessionConfirmedUntil(source),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			confirmSecondFactor: confirmSecondFactor(source),
			recoverSecondFactor: recoverSecondFactor(source),
			enrollSecondFactor: enrollSecondFactor(source),
			activateSecondFactor: activateSecondFactor(source),
			regenerateRecoveryCodes: regenerateRecoveryCodes(source),
			disableSecondFactor: disableSecondFactor(source),
			requestStepUp: requestStepUp(source),
			confirmStepUp: confirmStepUp(source),
		},
	};
}

/**
 * The two fields for your own `Viewer` type — `secondFactor { enabled
 * recoveryCodesLeft }` and `sessionConfirmedUntil` — read from the request's
 * session, with the same options as `secondFactorResolvers`.
 *
 * ```ts
 * resolvers: { Viewer: secondFactorViewerFields({ auth, freshWithin: '10m' }) }
 * ```
 */
export function secondFactorViewerFields<
	A extends SecondFactorAuth,
	const T extends string = never,
	Ctx = Context,
>(options: SecondFactorResolversOptions<A, T, Ctx>): SecondFactorViewerFields {
	const source = depsOf(options);
	return {
		secondFactor: status(source),
		sessionConfirmedUntil: sessionConfirmedUntil(source),
	};
}
