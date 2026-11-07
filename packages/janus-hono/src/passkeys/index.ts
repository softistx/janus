/**
 * The passkey routes for Hono, gathered from the files beside this one:
 * `routes.ts` (the sub-app) and `types.ts` (its options and the part of
 * `auth` it calls).
 */

export { passkeyRoutes } from './routes';
export type {
	PasskeyAuth,
	PasskeyRoutesOptions,
	PasskeySurface,
	PasskeysSurface,
	PasskeyTypeApi,
	PasskeyTypeNames,
	StepUpPasskeySurface,
} from './types';
