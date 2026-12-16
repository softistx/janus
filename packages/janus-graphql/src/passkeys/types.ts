/**
 * The types of the passkey resolvers: the part of `janus()`'s answer they
 * call, their options, and the resolver map they return.
 */

import type { Passkey, Session, SignedIn } from '@softistx/janus';
import type { DeviceCookieOptions } from '../device';
import type {
	PasskeyAuthSource,
	PasskeyFirstFactorSurface,
	PasskeyManageSurface,
} from './first-factor.types';

/** The user as these resolvers read one. */
export type AnyUser = { readonly type: string; readonly id: string };

/** A session as `authenticate` answers it for a request that presented one. */
export interface Current {
	readonly via: 'session';
	readonly user: AnyUser;
	readonly session: Session;
	readonly token: string;
	readonly renewed: boolean;
}

/** What a user type answers once `janus()` is given `passkeys` and a `secondFactor`. */
export interface PasskeyTypeApi {
	readonly passkeys: {
		registrationOptions(user: { readonly id: string }): Promise<{
			readonly options: Readonly<Record<string, unknown>>;
			readonly challenge: string;
			readonly expiresAt: Date;
		}>;
		register(
			current: Current,
			input: {
				readonly challenge: string;
				readonly response: unknown;
				readonly name: string;
			},
		): Promise<Passkey>;
		list(user: { readonly id: string }): Promise<readonly Passkey[]>;
		rename(
			user: { readonly id: string },
			credentialId: string,
			name: string,
		): Promise<boolean>;
		remove(current: Current, credentialId: string): Promise<boolean>;
	};
	readonly secondFactor: {
		confirmPasskey(
			challenge: string,
			assertion: unknown,
			options?: {
				readonly device?: string | null;
				readonly guard?: (user: AnyUser) => void | Promise<void>;
			},
		): Promise<SignedIn<AnyUser>>;
	};
}

/**
 * What these resolvers call of every `janus()` answer: `authenticate` and the
 * session `cookie`. The passkey surface is required beside it by
 * {@link PasskeySurface}: loosely typed on purpose, the types of your
 * instance narrow its own calls.
 */
export interface PasskeyAuth {
	authenticate(
		request: Request,
		options?: { readonly type?: string },
	): Promise<Current | null>;
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
}

/**
 * What `auth` must carry besides {@link PasskeyAuth}: `passkeys` and
 * `secondFactor.confirmPasskey` at its top (one user type; `type` then only
 * limits the fields), or under the named `type` with several. An instance whose `janus()` was given
 * no `passkeys` carries neither, and is refused on `auth`.
 */
export type PasskeySurface<T extends string> = [T] extends [never]
	? PasskeyTypeApi
	: PasskeyTypeApi | { readonly [K in T]: PasskeyTypeApi };

/** What `passkeyResolvers()` takes. */
export interface PasskeyResolversOptions<
	A extends PasskeyAuth = PasskeyAuth,
	T extends string = string,
	F extends boolean = false,
	Ctx = Context,
> {
	/**
	 * What `janus()` answered; its instance needs `passkeys` (and a
	 * `secondFactor` for `confirmSecondFactorPasskey`; with `firstFactor: true`
	 * it is optional, and `passkeys.firstFactor: true` is required). Or
	 * a function of the GraphQL context answering the instance that serves the
	 * request — `(ctx) => instances.get(ctx.host)` — to serve several tenants
	 * from one schema. It runs on every field, awaited when it returns a
	 * promise; `null` for none is `UNAUTHENTICATED`, 401. An instance that
	 * lacks the surface is then a `TypeError` on that request, not at wiring.
	 * Give `useJanus()` the same function.
	 */
	readonly auth: PasskeyAuthSource<
		A &
			(F extends true
				? PasskeyManageSurface<T> & PasskeyFirstFactorSurface<T>
				: PasskeySurface<T>),
		Ctx
	>;
	/**
	 * Add the passwordless sign-in fields, `passkeySignInOptions` and
	 * `passkeySignIn` (SDL: `janusPasskeySignInTypeDefs`). Needs
	 * `janus({ passkeys: { firstFactor: true } })`. Off by default: the
	 * resolver map holds the six fields of `janusPasskeyTypeDefs` only.
	 */
	readonly firstFactor?: F;
	/**
	 * The user type that registers, lists and signs in with passkeys. Needed
	 * when several user types are configured (`auth.<type>.passkeys` is then
	 * the surface); it also limits the fields to that type's users.
	 */
	readonly type?: T;
	/**
	 * Answer the session token in `PasskeySignedIn.token` instead of setting
	 * the session cookie, for a backend-for-frontend that keeps the token in
	 * its own cookie and forwards it as `Authorization: Bearer`. Off by
	 * default: the cookie is set and `token` is null.
	 */
	readonly answerToken?: boolean;
	/**
	 * Track the device of the passkey sign-in, as a sign-in mutation does:
	 * `true`, or the device cookie's attributes as `deviceOf` and
	 * `sendDevice` take them. Needs `janus({ devices })`: a visitor without
	 * the cookie is then a new device (`newDevice`, `user.newDeviceSignedIn`)
	 * and gets the cookie. Off by default, and `janus()` without `devices`
	 * refuses a device.
	 */
	readonly device?: DeviceCookieOptions | true;
	/**
	 * Your policy for `passkeySignIn` (with `firstFactor: true`) and for
	 * `confirmSecondFactorPasskey`: runs once the assertion verified and the
	 * user is known, **before the session and its
	 * cookie exist**; throw to refuse (an e-mail domain that must sign in
	 * through SSO). A thrown `GraphQLError` is answered as it is. The
	 * passkey's use is not recorded and no session, cookie or device token
	 * is made. Needs `@softistx/janus` with the `guard` option of
	 * `passkeys.signIn` and `secondFactor.confirmPasskey`. Off by default.
	 */
	readonly signInGuard?: (user: AnyUser, ctx: Ctx) => void | Promise<void>;
}

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** `Query.passkeySignInOptions`, present with `firstFactor: true`. */
export type PasskeySignInOptionsResolver = (
	parent: unknown,
	args: unknown,
	ctx: Context,
) => Promise<SignInChallengeOut>;

/** `Mutation.passkeySignIn`, present with `firstFactor: true`. */
export type PasskeySignInResolver = (
	parent: unknown,
	args: { readonly challenge: string; readonly assertion: string },
	ctx: Context,
) => Promise<SignedInOut>;

/**
 * The resolver map, keyed as `createSchema` expects. `F` is the `firstFactor`
 * option `passkeyResolvers()` was given: with `true`, `passkeySignInOptions`
 * and `passkeySignIn` are defined; with the default (`boolean`) they may be
 * absent.
 */
export interface PasskeyResolvers<F extends boolean = boolean> {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Query: {
		readonly passkeys: (
			parent: unknown,
			args: unknown,
			ctx: Context,
		) => Promise<readonly PasskeyOut[]>;
		readonly passkeyRegistrationOptions: (
			parent: unknown,
			args: unknown,
			ctx: Context,
		) => Promise<RegistrationOut>;
	} & ([F] extends [true]
		? { readonly passkeySignInOptions: PasskeySignInOptionsResolver }
		: { readonly passkeySignInOptions?: PasskeySignInOptionsResolver });
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	readonly Mutation: {
		readonly registerPasskey: (
			parent: unknown,
			args: {
				readonly challenge: string;
				readonly response: string;
				readonly name: string;
			},
			ctx: Context,
		) => Promise<PasskeyOut>;
		readonly renamePasskey: (
			parent: unknown,
			args: { readonly credentialId: string; readonly name: string },
			ctx: Context,
		) => Promise<boolean>;
		readonly removePasskey: (
			parent: unknown,
			args: { readonly credentialId: string },
			ctx: Context,
		) => Promise<boolean>;
		readonly confirmSecondFactorPasskey: (
			parent: unknown,
			args: { readonly challenge: string; readonly assertion: string },
			ctx: Context,
		) => Promise<SignedInOut>;
	} & ([F] extends [true]
		? { readonly passkeySignIn: PasskeySignInResolver }
		: { readonly passkeySignIn?: PasskeySignInResolver });
}

export interface PasskeyOut {
	readonly credentialId: string;
	readonly name: string;
	readonly transports: readonly string[];
	readonly aaguid: string;
	readonly backupEligible: boolean;
	readonly backedUp: boolean;
	readonly createdAt: string;
	readonly lastUsedAt: string | null;
}

export interface RegistrationOut {
	/** The options as JSON text, for `navigator.credentials.create`. */
	readonly options: string;
	readonly challenge: string;
	readonly expiresAt: string;
}

/** `JanusPasskeySignInChallenge`: the options for `navigator.credentials.get`. */
export type SignInChallengeOut = RegistrationOut;

export interface SignedInOut {
	/** For a `user` field of your own on `PasskeySignedIn`. */
	readonly user: AnyUser;
	/** The session token with `answerToken`, else null. */
	readonly token: string | null;
	readonly userId: string;
	readonly expiresAt: string;
	readonly newDevice: boolean;
	/** `'passkey'` after `confirmSecondFactorPasskey`; absent after `passkeySignIn`. */
	readonly method?: 'passkey';
}
