/**
 * The API key surface, opt-in: `apiKeysTypeDefs` beside your own type
 * definitions and `apiKeysResolvers({ auth, lifetimes, authorize, bound? })`
 * for its fields — the signed-in user's keys, the keys bound to an object,
 * creating one (its secret answered once) and revoking one. Every field needs
 * a signed-in user and your `authorize`.
 */

export { apiKeysResolvers } from './resolvers';
export { apiKeysTypeDefs } from './sdl';
export type {
	ApiKeyCreateSubject,
	ApiKeyLifetimes,
	ApiKeyListSubject,
	ApiKeyRevokeSubject,
	ApiKeySubjectBase,
	ApiKeysAuth,
	ApiKeysAuthorize,
	ApiKeysResolvers,
	ApiKeysResolversOptions,
} from './types';
