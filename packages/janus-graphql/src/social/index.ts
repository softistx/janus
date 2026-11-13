/**
 * The social sign-in surface, opt-in: `janusSocialTypeDefs` beside your own
 * type definitions and `socialResolvers({ auth, type? })` for its fields.
 * The visitor's flow is kept by the caller (a BFF's own cookie); a completed
 * sign-in sets the session cookie.
 */

export { socialResolvers } from './resolvers';
export { janusSocialTypeDefs } from './sdl';
export type {
	SocialAuth,
	SocialAuthSource,
	SocialResolvers,
	SocialResolversOptions,
} from './types';
