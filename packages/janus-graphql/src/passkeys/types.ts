/**
 * The types of the passkey resolvers: the part of `janus()`'s answer they
 * call, their options, and the resolver map they return.
 */

import type { Passkey, Session, SignedIn } from '@softistx/janus';
import type { DeviceCookieOptions } from '../device';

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
			options?: { readonly device?: string | null },
		): Promise<SignedIn<AnyUser>>;
	};
}

/**
 * What these resolvers call of `janus()`'s answer: `authenticate`, the
 * session `cookie`, and — at the top with one user type, under the type's
 * name with several — `passkeys` and `secondFactor`. Loosely typed on
 * purpose: the types of your instance narrow its own calls. A call without
 * `passkeys` in `janus()` is refused at wiring.
 */
export interface PasskeyAuth extends Partial<PasskeyTypeApi> {
	authenticate(
		request: Request,
		options?: { readonly type?: string },
	): Promise<Current | null>;
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
}

/** What `passkeyResolvers()` takes. */
export interface PasskeyResolversOptions {
	/** What `janus()` answered; its instance needs `passkeys` (and a `secondFactor`). */
	readonly auth: PasskeyAuth;
	/**
	 * The user type that registers, lists and signs in with passkeys. Needed
	 * when several user types are configured (`auth.<type>.passkeys` is then
	 * the surface); it also limits the fields to that type's users.
	 */
	readonly type?: string;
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
}

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** The resolver map, keyed as `createSchema` expects. */
export interface PasskeyResolvers {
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
	};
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
	};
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

export interface SignedInOut {
	/** For a `user` field of your own on `PasskeySignedIn`. */
	readonly user: AnyUser;
	/** The session token with `answerToken`, else null. */
	readonly token: string | null;
	readonly userId: string;
	readonly expiresAt: string;
	readonly newDevice: boolean;
}
