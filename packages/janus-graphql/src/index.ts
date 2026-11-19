/**
 * `@softistx/janus-graphql` — `@softistx/janus` in a GraphQL server.
 *
 * - `useJanus({ auth, types?, access?, type?, clock?, loaders?, conditions? })` —
 *   the envelop plugin: `ctx.janus` on every request, and the directives —
 *   `@authenticated`, `@fresh`, `@permission` — applied to the schema;
 * - `janusTypeDefs` — the directives' SDL, also shipped as
 *   `graphql/janus.graphqls`;
 * - `applyJanusDirectives(schema, { auth })` — the schema transform alone;
 * - `requireUser(ctx, { type? })`, `requireFresh(ctx, maxAge)` and
 *   `can(ctx, permission, object)` — the calls a resolver makes itself;
 * - `janusMaskError({ report?, fallback?, mapCode? })` — Yoga's `maskError`: a
 *   `JanusError` as its code and status, `STORE_FAILED` as 503 and never as
 *   401 or 403, and every 5xx handed to `report`; `mapCode` answers your
 *   own codes. `janusErrorOf(error)` finds the `JanusError` under a
 *   resolver's error.
 * - `janusGraphQLError(error)` — a `JanusError` as the `GraphQLError` the
 *   client reads, and `denial(code, message?)` — a denial of your own.
 * - `janusConnection({ auth, access?, type?, clock?, upgrade? })` —
 *   subscriptions over graphql-ws: `onConnect` and `context` for its
 *   `useServer()`, a connection authenticated from its `connectionParams`
 *   or its upgrade request.
 *
 * - `janusAvatarTypeDefs`, `toJanusAvatar(user)` and `avatarResolvers({ url })`
 *   — the opt-in `JanusAvatar` type, its `url(size:)` pointing at your own
 *   authenticated route (`graphql/janus-avatar.graphqls`).
 *
 * - `janusSocialTypeDefs` and `socialResolvers({ auth, type? })` — the opt-in
 *   social sign-in fields: `socialSignInStart`, `socialSignInComplete`,
 *   `linkSocial`, `unlinkSocial` and `socialLinks`
 *   (`graphql/janus-social.graphqls`).
 *
 * - `janusSecondFactorTypeDefs` and `secondFactorResolvers({ auth, type?, answerToken?,
 *   device?, freshWithin?, guard?, sendStepUpCode? })` — the opt-in TOTP fields: the
 *   sign-in challenge, `confirmSecondFactor`, `recoverSecondFactor`, `enrollSecondFactor`,
 *   `activateSecondFactor`, `regenerateRecoveryCodes`, `disableSecondFactor`, `secondFactor`,
 *   `requestStepUp`, `confirmStepUp` and `sessionConfirmedUntil`
 *   (`graphql/janus-second-factor.graphqls`); `secondFactorViewerFields` puts two of them
 *   on your `Viewer`.
 * - `janusPasskeyTypeDefs` and `passkeyResolvers({ auth, type?, answerToken?, device? })`
 *   — the opt-in passkey fields: `passkeys`, `passkeyRegistrationOptions`,
 *   `registerPasskey`, `renamePasskey`, `removePasskey` and
 *   `confirmSecondFactorPasskey` (`graphql/janus-passkeys.graphqls`);
 *   `janusPasskeySignInTypeDefs` and `passkeyResolvers({ auth, firstFactor: true })`
 *   add `passkeySignInOptions` and `passkeySignIn`
 *   (`graphql/janus-passkey-sign-in.graphqls`), and `auth` may be a function
 *   of the context.
 *
 * - `janusInvitationTypeDefs` and `invitationResolvers({ auth, authorize, sendInvitation?,
 *   answerCode?, answerToken?, device?, inviterType? })` — the opt-in invitation fields:
 *   `invitations`, `issueInvitation`, `resendInvitation`, `revokeInvitation`,
 *   `invitationPreview` and `acceptInvitation` (`graphql/janus-invitations.graphqls`).
 *
 * - `apiKeysTypeDefs` and `apiKeysResolvers({ auth, lifetimes, authorize: { create, list,
 *   revoke }, bound? })` — the opt-in API key fields: `apiKeys`, `boundApiKeys`,
 *   `apiKeyLifetimes`, `createApiKey` (the secret answered once) and `revokeApiKey`
 *   (`graphql/janus-api-keys.graphqls`).
 *
 * - `deviceOf(request, options?)`, `sendDevice(request, deviceToken, options?)`,
 *   `DEVICE_COOKIE` and `DeviceCookieOptions` — the device cookie a sign-in
 *   mutation reads and sets.
 *
 * It defines no error class: every denial goes through `denial()` and is a
 * `GraphQLError` (the one other error is `avatarResolvers`' bad-size
 * `BAD_USER_INPUT`), and what it lets through is `@softistx/janus`'s own.
 */

export {
	type ApiKeyCreateSubject,
	type ApiKeyLifetimes,
	type ApiKeyListSubject,
	type ApiKeyRevokeSubject,
	type ApiKeySubjectBase,
	type ApiKeysAuth,
	type ApiKeysAuthorize,
	type ApiKeysResolvers,
	type ApiKeysResolversOptions,
	apiKeysResolvers,
	apiKeysTypeDefs,
} from './api-keys';
export {
	type AvatarOwner,
	type AvatarParent,
	type AvatarResolvers,
	type AvatarResolversOptions,
	avatarResolvers,
	janusAvatarTypeDefs,
	toJanusAvatar,
} from './avatar';
export { janusConnection } from './connection/connection';
export type {
	ConnectionContext,
	JanusConnection,
	JanusConnectionOptions,
} from './connection/types';
export {
	DEVICE_COOKIE,
	type DeviceCookieOptions,
	deviceOf,
	sendDevice,
} from './device';
export {
	applyJanusDirectives,
	type JanusDirectivesOptions,
} from './directives/apply';
export {
	type DenialCode,
	denial,
	type JanusMaskError,
	type JanusMaskErrorOptions,
	janusGraphQLError,
	janusMaskError,
	type MaskError,
} from './errors';
export { requireFresh } from './fresh';
export { can, type RequireUserOptions, requireUser } from './helpers';
export {
	type InvitationAction,
	type InvitationAuth,
	type InvitationResolvers,
	type InvitationResolversOptions,
	type InvitationSubject,
	invitationResolvers,
	janusInvitationTypeDefs,
} from './invitations';
export type { MappedCode } from './map-code';
export {
	janusPasskeySignInTypeDefs,
	janusPasskeyTypeDefs,
	type PasskeyAuth,
	type PasskeyAuthSource,
	type PasskeyFirstFactorSurface,
	type PasskeyFirstFactorTypeApi,
	type PasskeyManageSurface,
	type PasskeyManageTypeApi,
	type PasskeyResolvers,
	type PasskeyResolversOptions,
	type PasskeySurface,
	type PasskeyTypeApi,
	passkeyResolvers,
} from './passkeys';
export { useJanus } from './plugin';
export { janusErrorOf } from './report';
export { janusTypeDefs } from './sdl';
export {
	type ChallengeIn,
	type ChallengeOut,
	janusSecondFactorTypeDefs,
	type SecondFactorAction,
	type SecondFactorAuth,
	type SecondFactorAuthSource,
	type SecondFactorResolvers,
	type SecondFactorResolversOptions,
	type SecondFactorSurface,
	type SecondFactorTypeApi,
	type SecondFactorViewerFields,
	secondFactorChallengeOut,
	secondFactorResolvers,
	secondFactorViewerFields,
} from './second-factor';
export {
	janusSocialTypeDefs,
	type SocialAuth,
	type SocialAuthSource,
	type SocialResolvers,
	type SocialResolversOptions,
	socialResolvers,
} from './social';
export type {
	Auth,
	AuthContext,
	AuthSource,
	JanusContext,
	JanusOnContext,
	JanusOptions,
	UserOfAuth,
} from './types';
export type { Conditions, LoadedObject, Loaders } from './wiring';
