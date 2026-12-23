/**
 * What `janus()` accepts, and how it is resolved at run time.
 *
 * The types refuse first, on the offending key (`../types/checks.ts`). What
 * follows at run time is the net for JavaScript callers, and every refusal is a
 * bare `TypeError`: a configuration is written when the application is wired,
 * never from a request.
 *
 * Gathered here from the files beside this one.
 */

export type { ApiKeysConfig, ServiceKeysConfig } from './api-keys-config';
export type {
	EmailSignUp,
	EmailSignUpCheck,
	EmailSignUpConfig,
} from './email-sign-up-config';
export type { PasswordHasher } from './hasher';
export type { InvitationsConfig } from './invitations-config';
export type {
	CookieConfig,
	DevicesConfig,
	JanusConfig,
	MailConfig,
	MailThrottleConfig,
	MultiTypeConfig,
	SecondFactorConfig,
	SecondFactorThrottleConfig,
	SignInConfig,
	SignInThrottleConfig,
	SingleTypeConfig,
} from './janus-config';
export type { LiveTokens } from './live-tokens';
export type { MagicLinkConfig } from './magic-link-config';
export { foldName, type Normalize, normalizeEmail } from './normalize';
export type { LegacyRpId, PasskeysConfig } from './passkeys-config';
export type { PasswordConfig } from './password-config';
export { isPhoneAddress, NOT_E164, normalizePhone } from './phone';
export {
	PHONE_VERIFIED,
	RESERVED_FIELDS,
	RESERVED_TYPES,
	SINGLE_TYPE,
} from './reserved';
export { resolveConfig } from './resolve-config';
export type {
	ResolvedConfig,
	ResolvedSocial,
	ResolvedType,
} from './resolved-config';
export type { SignInCodeConfig } from './sign-in-code-config';
export type {
	FederatedAmr,
	SocialConfig,
	SocialIdentity,
	SocialProfile,
	SocialProvider,
	SocialProviderResolver,
	SocialStepUpRequest,
	SocialUnverifiedHolder,
} from './social-config';
export type {
	FieldsJson,
	PhoneConfig,
	SessionConfig,
	UserSchema,
	UserTypeConfig,
} from './user-type';
