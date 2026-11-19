/** The types of the first-factor passkey sign-in and of `auth` chosen per request. */

import type { SignedIn } from '@softistx/janus';
import type { AnyUser, Context, PasskeyTypeApi } from './types';

/**
 * What a user type answers once `janus()` is given `passkeys` with
 * `firstFactor: true`: the passwordless sign-in.
 */
export interface PasskeyFirstFactorTypeApi {
	readonly passkeys: {
		signInOptions(): Promise<{
			readonly options: Readonly<Record<string, unknown>>;
			readonly challenge: string;
			readonly expiresAt: Date;
		}>;
		signIn(
			challenge: string,
			response: unknown,
			options?: {
				readonly device?: string | null;
				readonly guard?: (user: AnyUser) => void | Promise<void>;
			},
		): Promise<SignedIn<AnyUser>>;
	};
}

/** What `firstFactor: true` also requires of `auth`, as {@link PasskeySurface} does. */
export type PasskeyFirstFactorSurface<T extends string> = [T] extends [never]
	? PasskeyFirstFactorTypeApi
	:
			| PasskeyFirstFactorTypeApi
			| { readonly [K in T]: PasskeyFirstFactorTypeApi };

/**
 * `auth` as `passkeyResolvers()` takes it: the instance, or a function of the
 * GraphQL context answering the instance that serves the request (`null` for
 * none), as `useJanus()` takes it.
 */
export type PasskeyAuthSource<A, Ctx = Context> =
	| A
	| ((ctx: Ctx) => A | null | undefined | Promise<A | null | undefined>);

/** What the management fields need when `firstFactor` is on: `passkeys` alone, a `secondFactor` being optional then. */
export interface PasskeyManageTypeApi {
	readonly passkeys: PasskeyTypeApi['passkeys'];
}

/** {@link PasskeyManageTypeApi} as {@link PasskeySurface} places it. */
export type PasskeyManageSurface<T extends string> = [T] extends [never]
	? PasskeyManageTypeApi
	: PasskeyManageTypeApi | { readonly [K in T]: PasskeyManageTypeApi };
