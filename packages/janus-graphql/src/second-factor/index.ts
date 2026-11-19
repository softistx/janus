/**
 * The TOTP second-factor surface, opt-in: `janusSecondFactorTypeDefs` beside
 * your own type definitions and `secondFactorResolvers({ auth, type? })` for
 * its fields. A completed second-factor sign-in sets the session cookie;
 * your policy (who must hold a factor, the freshness window) is an option or
 * a hook.
 */

export { secondFactorResolvers, secondFactorViewerFields } from './resolvers';
export { janusSecondFactorTypeDefs } from './sdl';
export { secondFactorChallengeOut } from './shape';
export type {
	ChallengeIn,
	ChallengeOut,
	SecondFactorAction,
	SecondFactorAuth,
	SecondFactorAuthSource,
	SecondFactorResolvers,
	SecondFactorResolversOptions,
	SecondFactorSurface,
	SecondFactorTypeApi,
	SecondFactorViewerFields,
} from './types';
