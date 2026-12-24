import type { AvatarApi } from './avatar';
import type { ChangeEmailApi } from './change-email';
import type { ChangePhoneApi } from './change-phone';
import type { ResetPasswordApi, SignInCodeApi } from './email-flows';
import type { FindByEmailApi } from './find-by-email';
import type { FindOrCreateApi } from './find-or-create';
import type {
	EmailOf,
	EmailSignsUp,
	FieldsInput,
	LoginOf,
	PhoneOf,
	PhoneSignsUp,
	UserOfType,
} from './inference';
import type { MagicLinkApi } from './magic-link';
import type {
	PasskeyFirstFactorApi,
	PasskeySignInApi,
	PasskeysApi,
} from './passkeys';
import type { PasswordApi, SignUpPrepareApi } from './password';
import type { PhoneCodeApi } from './phone-code';
import type { ProvenSignInApi } from './proven-sign-in';
import type { RevokeEmailSignInsApi } from './revoke-email-sign-ins';
import type { SecondFactorApi } from './second-factor';
import type { SignedIn, SignInResult } from './sign-in';
import type {
	StepUpApi,
	StepUpByApp,
	StepUpByEmail,
	StepUpPasskeyApi,
} from './step-up';
import type { UserTypeApi } from './user-type';
import type { VerifyEmailApi } from './verify-email';

/**
 * What a sign-in other than the password's answers — a code, a link, or
 * the application's own proof: a session, or a challenge when the type has
 * a password in an instance given a `secondFactor`, since none of them
 * proves the factor.
 */
export type SignInAnswer<
	Name extends string,
	Def,
	TwoFactor extends boolean,
> = TwoFactor extends true
	? [LoginOf<Def>] extends [never]
		? [EmailOf<Def>] extends [never]
			? SignedIn<UserOfType<Name, Def>>
			: SignInResult<UserOfType<Name, Def>>
		: SignInResult<UserOfType<Name, Def>>
	: SignedIn<UserOfType<Name, Def>>;

/** Who a code or link was issued to: `null` for an address signing up. */
type EmailHolder<
	Name extends string,
	Def,
	Key extends 'signInCode' | 'magicLink',
> =
	EmailSignsUp<Def, Key> extends true
		? UserOfType<Name, Def> | null
		: UserOfType<Name, Def>;

/** What confirming a code or link answers: with `created` where the type signs up by it. */
type EmailAnswer<
	Name extends string,
	Def,
	TwoFactor extends boolean,
	Key extends 'signInCode' | 'magicLink',
> =
	EmailSignsUp<Def, Key> extends true
		? SignInAnswer<Name, Def, TwoFactor> & {
				/** Whether this confirmation created the user. */
				readonly created: boolean;
			}
		: SignInAnswer<Name, Def, TwoFactor>;

/**
 * The whole surface of one user type, with only the flows its configuration
 * allows. `TwoFactor` is whether `janus()` was given a `secondFactor`, and
 * `Passkeys` whether it was given `passkeys` (`'first'` with `firstFactor: true`).
 */
export type TypeApi<
	Name extends string,
	Def,
	TwoFactor extends boolean = false,
	Passkeys extends boolean | 'first' = false,
> = UserTypeApi<UserOfType<Name, Def>, FieldsInput<Def>> &
	AvatarApi<UserOfType<Name, Def>> &
	ProvenSignInApi<UserOfType<Name, Def>, SignInAnswer<Name, Def, TwoFactor>> &
	([LoginOf<Def>] extends [never]
		? // A passwordless type with an e-mail has a second factor too: its
			// account name is the e-mail.
			TwoFactor extends true
			? [EmailOf<Def>] extends [never]
				? unknown
				: SecondFactorApi<UserOfType<Name, Def>>
			: unknown
		: TwoFactor extends true
			? PasswordApi<
					UserOfType<Name, Def>,
					FieldsInput<Def>,
					LoginOf<Def>,
					SignInResult<UserOfType<Name, Def>>
				> &
					SecondFactorApi<UserOfType<Name, Def>> &
					(Passkeys extends true | 'first'
						? PasskeysApi<UserOfType<Name, Def>> &
								PasskeySignInApi<UserOfType<Name, Def>>
						: unknown)
			: PasswordApi<UserOfType<Name, Def>, FieldsInput<Def>, LoginOf<Def>>) &
	// First-factor passkeys need no password and no second factor: the
	// register/list/remove surface and the passwordless sign-in are there
	// whatever the type's login, and with or without a `secondFactor`.
	(Passkeys extends 'first'
		? PasskeysApi<UserOfType<Name, Def>> &
				PasskeyFirstFactorApi<UserOfType<Name, Def>>
		: unknown) &
	([LoginOf<Def>] extends [never]
		? unknown
		: [EmailOf<Def>] extends [never]
			? unknown
			: [LoginOf<Def>] extends [EmailOf<Def>]
				? SignUpPrepareApi<UserOfType<Name, Def>, FieldsInput<Def>>
				: unknown) &
	([LoginOf<Def>] extends [never]
		? [EmailOf<Def>] extends [never]
			? unknown
			: FindOrCreateApi<UserOfType<Name, Def>, FieldsInput<Def>>
		: FindOrCreateApi<UserOfType<Name, Def>, FieldsInput<Def>>) &
	([EmailOf<Def>] extends [never]
		? unknown
		: FindByEmailApi<UserOfType<Name, Def>> &
				RevokeEmailSignInsApi &
				VerifyEmailApi<UserOfType<Name, Def>> &
				ChangeEmailApi<UserOfType<Name, Def>> &
				SignInCodeApi<
					UserOfType<Name, Def>,
					EmailAnswer<Name, Def, TwoFactor, 'signInCode'>,
					EmailHolder<Name, Def, 'signInCode'>
				> &
				MagicLinkApi<
					UserOfType<Name, Def>,
					EmailAnswer<Name, Def, TwoFactor, 'magicLink'>,
					EmailHolder<Name, Def, 'magicLink'>
				> &
				StepUpApi<
					UserOfType<Name, Def>,
					TwoFactor extends true
						?
								| StepUpByEmail<UserOfType<Name, Def>>
								| StepUpByApp<UserOfType<Name, Def>>
						: StepUpByEmail<UserOfType<Name, Def>>
				> &
				// A step-up by passkey needs the password's second factor too.
				([LoginOf<Def>] extends [never]
					? unknown
					: TwoFactor extends true
						? Passkeys extends true | 'first'
							? StepUpPasskeyApi<UserOfType<Name, Def>>
							: unknown
						: unknown)) &
	([LoginOf<Def>] extends [never]
		? unknown
		: [EmailOf<Def>] extends [never]
			? unknown
			: ResetPasswordApi<UserOfType<Name, Def>>) &
	// A phone, beside or without an e-mail: its own code, the e-mailed one
	// untouched.
	([PhoneOf<Def>] extends [never]
		? unknown
		: PhoneCodeApi<
				UserOfType<Name, Def>,
				SignInAnswer<Name, Def, TwoFactor>,
				PhoneSignsUp<Def> extends true
					? UserOfType<Name, Def> | null
					: UserOfType<Name, Def>
			> &
				ChangePhoneApi<UserOfType<Name, Def>>) &
	// First-factor passkeys stand without a TOTP: nothing is sealed. Their
	// `passkeys` surface is typed above, whatever the login.
	([LoginOf<Def>] extends [never]
		? unknown
		: TwoFactor extends true
			? unknown
			: Passkeys extends 'first'
				? PasskeySignInApi<UserOfType<Name, Def>>
				: unknown);
