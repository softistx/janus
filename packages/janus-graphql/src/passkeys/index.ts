/**
 * The passkey surface, opt-in: `janusPasskeyTypeDefs` beside your own type
 * definitions and `passkeyResolvers({ auth, type? })` for its fields. The
 * WebAuthn options, responses and assertions travel as JSON strings; a
 * passkey sign-in sets the session cookie. With `passkeys: { firstFactor: true }`,
 * `janusPasskeySignInTypeDefs` and `passkeyResolvers({ auth, firstFactor: true })`
 * add the passwordless sign-in; `auth` may be a function of the context.
 */

export type {
	PasskeyAuthSource,
	PasskeyFirstFactorSurface,
	PasskeyFirstFactorTypeApi,
	PasskeyManageSurface,
	PasskeyManageTypeApi,
} from './first-factor.types';
export { passkeyResolvers } from './resolvers';
export { janusPasskeyTypeDefs } from './sdl';
export { janusPasskeySignInTypeDefs } from './sign-in.sdl';
export type {
	PasskeyAuth,
	PasskeyResolvers,
	PasskeyResolversOptions,
	PasskeySurface,
	PasskeyTypeApi,
} from './types';
