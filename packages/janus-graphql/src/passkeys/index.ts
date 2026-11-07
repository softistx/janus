/**
 * The passkey surface, opt-in: `janusPasskeyTypeDefs` beside your own type
 * definitions and `passkeyResolvers({ auth, type? })` for its fields. The
 * WebAuthn options, responses and assertions travel as JSON strings; a
 * passkey sign-in sets the session cookie.
 */

export { passkeyResolvers } from './resolvers';
export { janusPasskeyTypeDefs } from './sdl';
export type {
	PasskeyAuth,
	PasskeyResolvers,
	PasskeyResolversOptions,
	PasskeySurface,
	PasskeyTypeApi,
} from './types';
