/**
 * The social sign-in routes for Hono, gathered from the files beside this
 * one: `routes.ts` (the sub-app), `types.ts` (its options and the part of
 * `auth` it calls), `refusals.ts` (which errors redirect) and `redirect.ts`
 * (where the visitor lands).
 */

export { socialRoutes } from './routes';
export type {
	SecondFactorOf,
	SocialAuth,
	SocialRoutesOptions,
	SocialSurface,
} from './types';
