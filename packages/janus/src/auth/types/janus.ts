/**
 * The whole surface: one user type's, every configuration's, and what
 * `janus(config)` answers.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { JanusConfig, MultiTypeConfig, SingleTypeConfig } from '../config';
import type { ApiKeysApi } from './api-keys';
import type { AvatarApi } from './avatar';
import type { AnyTypeChangeEmailApi, ChangeEmailApi } from './change-email';
import type {
	ResetPasswordApi,
	SignInCodeApi,
	VerifyEmailApi,
} from './email-flows';
import type { FindByEmailApi } from './find-by-email';
import type { FindOrCreateApi } from './find-or-create';
import type {
	EmailOf,
	FieldsInput,
	LoginOf,
	SingleAsType,
	TypesOf,
	UserOf,
	UserOfType,
} from './inference';
import type { MagicLinkApi } from './magic-link';
import type { PasswordApi, SignUpPrepareApi } from './password';
import type { ProvenSignInApi } from './proven-sign-in';
import type { AnyTypeResetPasswordApi } from './reset-password';
import type { SecondFactorApi } from './second-factor';
import type { Authenticated, Principal, RequestLike, Session } from './session';
import type { SecondFactorRequired, SignedIn, SignInResult } from './sign-in';
import type { SocialApi } from './social';
import type { StepUpApi, StepUpByApp, StepUpByEmail } from './step-up';
import type { UserRef } from './user';
import type { UserTypeApi } from './user-type';
import type { AnyTypeVerifyEmailApi } from './verify-email';

/**
 * What a sign-in other than the password's answers — a code, a link, or
 * the application's own proof: a session, or a challenge when the type has
 * a password in an instance given a `secondFactor`, since none of them
 * proves the factor.
 */
type SignInAnswer<
	Name extends string,
	Def,
	TwoFactor extends boolean,
> = TwoFactor extends true
	? [LoginOf<Def>] extends [never]
		? SignedIn<UserOfType<Name, Def>>
		: SignInResult<UserOfType<Name, Def>>
	: SignedIn<UserOfType<Name, Def>>;

/**
 * The whole surface of one user type, with only the flows its configuration
 * allows. `TwoFactor` is whether `janus()` was given a `secondFactor`.
 */
export type TypeApi<
	Name extends string,
	Def,
	TwoFactor extends boolean = false,
> = UserTypeApi<UserOfType<Name, Def>, FieldsInput<Def>> &
	AvatarApi<UserOfType<Name, Def>> &
	ProvenSignInApi<UserOfType<Name, Def>, SignInAnswer<Name, Def, TwoFactor>> &
	([LoginOf<Def>] extends [never]
		? unknown
		: TwoFactor extends true
			? PasswordApi<
					UserOfType<Name, Def>,
					FieldsInput<Def>,
					LoginOf<Def>,
					SignInResult<UserOfType<Name, Def>>
				> &
					SecondFactorApi<UserOfType<Name, Def>>
			: PasswordApi<UserOfType<Name, Def>, FieldsInput<Def>, LoginOf<Def>>) &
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
				VerifyEmailApi<UserOfType<Name, Def>> &
				ChangeEmailApi<UserOfType<Name, Def>> &
				SignInCodeApi<
					UserOfType<Name, Def>,
					SignInAnswer<Name, Def, TwoFactor>
				> &
				MagicLinkApi<
					UserOfType<Name, Def>,
					SignInAnswer<Name, Def, TwoFactor>
				> &
				StepUpApi<
					UserOfType<Name, Def>,
					TwoFactor extends true
						? [LoginOf<Def>] extends [never]
							? StepUpByEmail<UserOfType<Name, Def>>
							:
									| StepUpByEmail<UserOfType<Name, Def>>
									| StepUpByApp<UserOfType<Name, Def>>
						: StepUpByEmail<UserOfType<Name, Def>>
				>) &
	([LoginOf<Def>] extends [never]
		? unknown
		: [EmailOf<Def>] extends [never]
			? unknown
			: ResetPasswordApi<UserOfType<Name, Def>>);

/** What every configuration answers, whatever its user types. */
export interface SharedApi<U extends { readonly type: string }> {
	/**
	 * With `apiKey: true`, a key-shaped bearer is also accepted: it answers a
	 * {@link Principal} you narrow on `via` (`'session'` or `'apiKey'`). A key
	 * has no session, is never fresh and renews nothing. Without it, a
	 * key-shaped bearer answers `null` (anonymous). Needs `janus({ apiKeys })`,
	 * a `TypeError` otherwise.
	 */
	authenticate<T extends U['type'] = U['type']>(
		request: RequestLike,
		options: { readonly type?: T; readonly apiKey: true },
	): Promise<Principal<Extract<U, { readonly type: T }>> | null>;
	/**
	 * Who a request belongs to, or `null` for an anonymous one.
	 *
	 * Reads `Authorization: Bearer`, then `X-Session-Token`, then the cookie:
	 * **the first credential present wins, not the first valid one.** A lapsed
	 * or revoked session, a user gone or inactive, or a user of another type
	 * than `options.type` is anonymous. Renews a sliding session in passing.
	 *
	 * **An outage is not anonymous**: a store that cannot answer rejects with
	 * `STORE_FAILED`. Answer 503, never 401.
	 */
	authenticate<T extends U['type'] = U['type']>(
		request: RequestLike,
		options?: { readonly type?: T; readonly apiKey?: false },
	): Promise<Authenticated<Extract<U, { readonly type: T }>> | null>;

	/** Revokes the session a request presents. `false` when it presents none, or an unknown one. */
	signOut(request: RequestLike): Promise<boolean>;

	/**
	 * Revokes every session of a user, but `except` and, when `issuedBefore` is
	 * given, the ones created at or after it. Answers how many.
	 */
	signOutEverywhere(
		user: UserRef,
		options?: {
			readonly except?: string;
			/** Revokes only the sessions created strictly before this instant. */
			readonly issuedBefore?: Date;
		},
	): Promise<number>;

	/** The user with this id, whatever their type, or `null`. */
	findUser(id: string): Promise<U | null>;

	/** The user with this id, whatever their type, or `NOT_FOUND`. */
	getUser(id: string): Promise<U>;

	/** The session cookie, as `Set-Cookie` values. Synchronous. */
	readonly cookie: {
		readonly name: string;
		serialize(token: string, session: Session): string;
		clear(): string;
	};

	/**
	 * Deletes lapsed sessions and lapsed one-time tokens — the throttles' counts
	 * included — from the stores that implement `deleteExpiredSessions` /
	 * `deleteExpiredTokens`, and answers how many in all. `UNSUPPORTED` when
	 * neither does — a store with its own TTL does not need to.
	 */
	collectExpired(): Promise<number>;

	/** The user type names, in the order they were declared. */
	readonly types: readonly U['type'][];
}

/**
 * Whether a configuration may turn the second factor on. **A key that is
 * there at all counts**, optional or not: a `secondFactor` set from the
 * environment may be on at run time, and `signIn` must be typed for it.
 */
type TwoFactorOf<C> = 'secondFactor' extends keyof C ? true : false;

/**
 * The users of the types that have an e-mail, which `verifyEmail.confirm` and
 * `changeEmail.confirm` at the root of several types answer; nothing when no
 * type has one.
 */
type EmailUsers<C extends MultiTypeConfig> = {
	[K in keyof C['users'] & string]: [EmailOf<C['users'][K]>] extends [never]
		? never
		: UserOfType<K, C['users'][K]>;
}[keyof C['users'] & string];

/**
 * The users of the types that have both a login and an e-mail, as `TypeApi`
 * gates `ResetPasswordApi`: the ones `resetPassword.confirm` at the root
 * answers; nothing when no type has both.
 */
type ResetPasswordUsers<C extends MultiTypeConfig> = {
	[K in keyof C['users'] & string]: [LoginOf<C['users'][K]>] extends [never]
		? never
		: [EmailOf<C['users'][K]>] extends [never]
			? never
			: UserOfType<K, C['users'][K]>;
}[keyof C['users'] & string];

/**
 * `auth.apiKeys` — only when the configuration has the `apiKeys` block, with
 * the lifetimes it lists as the only ones `create` takes.
 */
type ApiKeysOf<C extends JanusConfig> = C extends {
	readonly apiKeys: { readonly lifetimes: readonly (infer L)[] };
}
	? ApiKeysApi<UserOf<C>, Extract<L, string | number>>
	: unknown;

/** The user types that configure `social`, by name. */
type SocialNames<C> = {
	[K in keyof TypesOf<C> & string]: TypesOf<C>[K] extends {
		readonly social: { readonly providers: object };
	}
		? K
		: never;
}[keyof TypesOf<C> & string];

/** The providers those types name. */
type SocialProviders<C> = {
	[K in SocialNames<C>]: TypesOf<C>[K] extends {
		readonly social: { readonly providers: infer P };
	}
		? keyof P & string
		: never;
}[SocialNames<C>];

/** Whether `social.complete` may ask for a second factor: a social type with a password, in an instance with a `secondFactor`. */
type SocialChallenge<C> =
	TwoFactorOf<C> extends true
		? true extends {
				[K in SocialNames<C>]: [LoginOf<TypesOf<C>[K]>] extends [never]
					? false
					: true;
			}[SocialNames<C>]
			? SecondFactorRequired
			: never
		: never;

/**
 * `auth.social` — only when a user type configures `social`, with the
 * providers it names as the only ones its calls take.
 */
type SocialOf<C extends JanusConfig> = [SocialNames<C>] extends [never]
	? unknown
	: SocialApi<
			{
				[K in SocialNames<C>]: UserOfType<K, TypesOf<C>[K]>;
			}[SocialNames<C>],
			SocialNames<C>,
			SocialProviders<C>,
			SocialChallenge<C>
		>;

/** What `janus(config)` answers. */
export type Janus<C extends JanusConfig> = SharedApi<UserOf<C>> &
	ApiKeysOf<C> &
	SocialOf<C> &
	(C extends MultiTypeConfig
		? {
				readonly [K in keyof C['users'] & string]: TypeApi<
					K,
					C['users'][K],
					TwoFactorOf<C>
				>;
			} & AvatarApi<UserOf<C>> &
				([EmailUsers<C>] extends [never]
					? unknown
					: AnyTypeChangeEmailApi<EmailUsers<C>> &
							AnyTypeVerifyEmailApi<EmailUsers<C>>) &
				([ResetPasswordUsers<C>] extends [never]
					? unknown
					: AnyTypeResetPasswordApi<ResetPasswordUsers<C>>)
		: C extends SingleTypeConfig
			? TypeApi<'user', SingleAsType<C>, TwoFactorOf<C>>
			: never);
