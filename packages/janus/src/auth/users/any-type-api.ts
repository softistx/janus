import type { AnyUser } from '../context';
import type {
	AvatarApi,
	ChangeEmailApi,
	ChangePhoneApi,
	FindByEmailApi,
	FindOrCreateApi,
	MagicLinkApi,
	PasskeyFirstFactorApi,
	PasskeySignInApi,
	PasskeysApi,
	PasswordApi,
	PhoneCodeApi,
	ProvenSignInApi,
	ResetPasswordApi,
	RevokeEmailSignInsApi,
	SecondFactorApi,
	SignInCodeApi,
	SignInResult,
	SignUpPrepareApi,
	StepUpApi,
	StepUpByApp,
	StepUpByEmail,
	StepUpPasskeyApi,
	UserTypeApi,
	VerifyEmailApi,
} from '../types';
import type { Input } from './flow-types';

/** Everything one user type answers. Which flows it has is decided by its types; all are built. */
export type AnyTypeApi = UserTypeApi<AnyUser, Input> &
	AvatarApi<AnyUser> &
	PasswordApi<AnyUser, Input, string, SignInResult<AnyUser>> &
	SignUpPrepareApi<AnyUser, Input> &
	SecondFactorApi<AnyUser> &
	PasskeysApi<AnyUser> &
	PasskeySignInApi<AnyUser> &
	PasskeyFirstFactorApi<AnyUser> &
	ProvenSignInApi<AnyUser, SignInResult<AnyUser>> &
	SignInCodeApi<AnyUser, SignInResult<AnyUser>, AnyUser | null> &
	MagicLinkApi<AnyUser, SignInResult<AnyUser>, AnyUser | null> &
	PhoneCodeApi<AnyUser, SignInResult<AnyUser>, AnyUser | null> &
	ChangePhoneApi<AnyUser> &
	StepUpApi<AnyUser, StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>> &
	StepUpPasskeyApi<AnyUser> &
	VerifyEmailApi<AnyUser> &
	ChangeEmailApi<AnyUser> &
	FindByEmailApi<AnyUser> &
	RevokeEmailSignInsApi &
	FindOrCreateApi<AnyUser, Input> &
	ResetPasswordApi<AnyUser>;
