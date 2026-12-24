/**
 * What `janus()` hands back, typed from the configuration it was given.
 *
 * The generic form is gathered here from the files beside this one; the
 * implementation works on a degenericised mirror and casts once, in
 * `auth/janus.ts`. That is `nxgt-data`'s shape, and it
 * keeps each schema's type travelling through every public method without
 * dragging a type parameter through every internal function.
 */

export type {
	ApiKey,
	ApiKeyListOptions,
	ApiKeyPage,
	ApiKeysApi,
	CreateApiKeyInput,
	CreatedApiKey,
	UserApiKey,
} from './api-keys';
export type { AvatarApi } from './avatar';
export type {
	AnyTypeChangeEmailApi,
	ChangeEmailApi,
	ChangeEmailOptions,
} from './change-email';
export type { ChangePhoneApi } from './change-phone';
export type { Checked } from './checks';
export type {
	IssuedCode,
	IssuedToken,
	ResetPasswordApi,
	ResetPasswordConfirmOptions,
	SignInCodeApi,
} from './email-flows';
export type { FindByEmailApi } from './find-by-email';
export type { FindOrCreateApi } from './find-or-create';
export type {
	EmailOf,
	LoginOf,
	PhoneOf,
	RequiredStringKeys,
	TypesOf,
	UserOf,
} from './inference';
export type {
	AcceptedInvitation,
	HistoryRecord,
	HistoryRefusal,
	ImportHistoryItem,
	ImportHistoryOptions,
	ImportHistoryReport,
	Invitation,
	InvitationAcceptedAs,
	InvitationPreview,
	InvitationsApi,
	IssuedInvitation,
} from './invitations';
export type { Janus } from './janus';
export type { MagicLinkApi } from './magic-link';
export type {
	Passkey,
	PasskeyFirstFactorApi,
	PasskeyRegistrationOptions,
	PasskeySignInApi,
	PasskeySignInChallenge,
	PasskeySignInOptions,
	PasskeysApi,
} from './passkeys';
export type { PasswordApi, SignUpPrepareApi } from './password';
export type {
	IssuedPhoneCode,
	PhoneCodeApi,
	PhoneProof,
	PreparedPhoneCode,
} from './phone-code';
export type {
	PreparedCode,
	PreparedRequest,
	PreparedSignUp,
	SignUpOutcome,
} from './prepared';
export type {
	ProvenSignInApi,
	ProvenSignInOptions,
} from './proven-sign-in';
export type { AnyTypeResetPasswordApi } from './reset-password';
export type { RevokeEmailSignInsApi } from './revoke-email-sign-ins';
export type {
	RecoveredSignIn,
	RecoveryCodesIssued,
	SecondFactorApi,
	SecondFactorEnrolment,
	SecondFactorResealed,
	SecondFactorSignInOptions,
	SpentRecoveryCode,
} from './second-factor';
export type {
	CreateServiceKeyBase,
	CreateServiceKeyInput,
	RotatedServiceKey,
	RotateServiceKeyBase,
	RotateServiceKeyInput,
	ServiceKeysApi,
	SystemPrincipal,
	UpdateServiceKeyInput,
} from './service-keys';
export type {
	Authenticated,
	HeaderRecord,
	KeyAuthenticated,
	Principal,
	RequestLike,
	ServiceKeyAuthenticated,
	Session,
} from './session';
export type { SharedApi } from './shared-api';
export type {
	SecondFactorMethod,
	SecondFactorProof,
	SecondFactorRequired,
	SecondFactorSignedIn,
	SignedIn,
	SignInOptions,
	SignInResult,
} from './sign-in';
export type {
	SocialApi,
	SocialCompleted,
	SocialLinked,
} from './social';
export type { SocialFlowStart, SocialLink } from './social-flow';
export type { SocialProfileClaims } from './social-profile';
export type { SocialStepUp, SocialStepUpProof } from './social-step-up';
export type {
	StepUpApi,
	StepUpByApp,
	StepUpByEmail,
	StepUpByPasskey,
	StepUpPasskeyApi,
} from './step-up';
export type { TypeApi } from './type-api';
export type {
	User,
	UserAvatar,
	UserBase,
	UserRef,
	WriteOptions,
} from './user';
export type { UserTypeApi } from './user-type';
export type {
	AnyTypeVerifyEmailApi,
	FirstProof,
	VerifyEmailApi,
	VerifyEmailOptions,
} from './verify-email';
