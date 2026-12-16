/** The part of `janus()`'s answer the second-factor resolvers call, and what they read of a user. */

import type {
	Session,
	SignedIn,
	StepUpByApp,
	StepUpByEmail,
} from '@softistx/janus';

/** The user as these resolvers read one. */
export type AnyUser = {
	readonly type: string;
	readonly id: string;
	readonly hasSecondFactor?: boolean;
};

/** A session as `authenticate` answers it for a request that presented one. */
export interface Current {
	readonly via: 'session';
	readonly user: AnyUser;
	readonly session: Session;
	readonly token: string;
	readonly renewed: boolean;
}

/** What a user type answers once `janus()` is given a `secondFactor` (and, for a step-up, an e-mail). */
export interface SecondFactorTypeApi {
	readonly secondFactor: {
		enroll(user: {
			readonly id: string;
		}): Promise<{ readonly secret: string; readonly uri: string }>;
		activate(
			user: { readonly id: string },
			code: string,
		): Promise<{ readonly recoveryCodes: readonly string[] }>;
		regenerateRecoveryCodes(
			user: { readonly id: string },
			code: string,
		): Promise<{ readonly recoveryCodes: readonly string[] }>;
		disable(user: { readonly id: string }): Promise<unknown>;
		confirm(
			challenge: string,
			code: string,
			options?: {
				readonly device?: string | null;
				readonly guard?: (user: AnyUser) => void | Promise<void>;
			},
		): Promise<SignedIn<AnyUser>>;
		recover(
			challenge: string,
			code: string,
			options?: {
				readonly device?: string | null;
				readonly guard?: (user: AnyUser) => void | Promise<void>;
			},
		): Promise<SignedIn<AnyUser> & { readonly recoveryCodesLeft: number }>;
		recoveryCodesLeft(user: { readonly id: string }): Promise<number | null>;
	};
	/** Absent on a user type with no e-mail. */
	readonly stepUp?: {
		request(user: {
			readonly id: string;
		}): Promise<StepUpByEmail<AnyUser> | StepUpByApp<AnyUser>>;
		confirm(
			request: Request,
			challenge: string,
			code: string,
		): Promise<Session>;
	};
}

/**
 * What these resolvers call of every `janus()` answer: `authenticate` and the
 * session `cookie`. The second-factor surface is required beside it by
 * {@link SecondFactorSurface}: loosely typed on purpose, the types of your
 * instance narrow its own calls.
 */
export interface SecondFactorAuth {
	authenticate(
		request: Request,
		options?: { readonly type?: string },
	): Promise<Current | null>;
	readonly cookie: {
		serialize(token: string, session: Session): string;
	};
}

/**
 * What `auth` must carry besides {@link SecondFactorAuth}: `secondFactor` (and
 * `stepUp`) at its top (one user type; `type` then only limits the fields),
 * or under the named `type` with several.
 */
export type SecondFactorSurface<T extends string> = [T] extends [never]
	? SecondFactorTypeApi
	: SecondFactorTypeApi | { readonly [K in T]: SecondFactorTypeApi };

/**
 * `auth` as `secondFactorResolvers()` takes it: the instance, or a function
 * of the GraphQL context answering the instance that serves the request
 * (`null` or `undefined` for none), as `passkeyResolvers()` takes it.
 */
export type SecondFactorAuthSource<A, Ctx = { readonly request?: Request }> =
	| A
	| ((ctx: Ctx) => A | null | undefined | Promise<A | null | undefined>);
