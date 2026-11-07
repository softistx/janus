/** What `passkeyRoutes()` takes and what it needs of `auth`. */

import type {
	Authenticated,
	Passkey,
	PasskeyRegistrationOptions,
	Session,
	SignedIn,
	SignInOptions,
	StepUpByPasskey,
} from '@softistx/janus';
import type { Context, MiddlewareHandler } from 'hono';
import type { DeviceCookieOptions } from '../device';
import type { Auth } from '../session';

/** The part of `auth.passkeys` these routes call. */
export interface PasskeysSurface {
	registrationOptions(user: {
		readonly id: string;
	}): Promise<PasskeyRegistrationOptions>;
	register(
		current: Authenticated<{ readonly id: string }>,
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
	remove(
		current: Authenticated<{ readonly id: string }>,
		credentialId: string,
	): Promise<boolean>;
}

/** The part of `auth.stepUp` the step-up routes call. */
export interface StepUpPasskeySurface {
	request(
		user: { readonly id: string },
		options: { readonly via: 'passkey' },
	): Promise<StepUpByPasskey<unknown>>;
	confirmPasskey(
		request: Request,
		challenge: string,
		assertion: unknown,
	): Promise<Session>;
}

/**
 * What a user type answers once `janus()` is given `passkeys` and a
 * `secondFactor`. `stepUp` is there for a type with an e-mail; without it the
 * step-up routes are not mounted.
 */
export interface PasskeyTypeApi {
	readonly passkeys: PasskeysSurface;
	readonly secondFactor: {
		confirmPasskey(
			challenge: string,
			assertion: unknown,
			options?: SignInOptions,
		): Promise<SignedIn<{ readonly id: string }>>;
	};
	readonly stepUp?: StepUpPasskeySurface;
}

/**
 * What `passkeyRoutes()` calls of every `janus()` answer: `authenticate` and
 * the session `cookie`. The passkey surface is required beside it by
 * {@link PasskeySurface}.
 */
export type PasskeyAuth = Auth<{
	readonly type: string;
	readonly id: string;
}>;

/**
 * What `auth` must carry besides {@link PasskeyAuth}: the surface of
 * {@link PasskeyTypeApi} at its top (one user type; `type` then only names
 * it for the session), or under the named `type` with several (`T` is the
 * `type` given). An instance whose `janus()` was given no `passkeys` carries
 * neither, and is refused.
 */
export type PasskeySurface<T extends string> = [T] extends [never]
	? PasskeyTypeApi
	: PasskeyTypeApi | { readonly [K in T]: PasskeyTypeApi };

/** The user types of `A` that answer the passkey surface: what `type` may name. */
export type PasskeyTypeNames<A> = Extract<
	{ [K in keyof A]: A[K] extends PasskeyTypeApi ? K : never }[keyof A],
	string
>;

/** What `passkeyRoutes()` takes besides `auth`. */
export interface PasskeyRoutesOptions<T extends string = string> {
	/**
	 * The user type that registers, lists and signs in with passkeys. Needed
	 * when several user types are configured (`auth.<type>.passkeys` is then
	 * the surface); it also limits the session to that type's users.
	 */
	readonly type?: T;
	/**
	 * The middleware that guards the routes behind a session, when
	 * `session(auth, { required: true })` is not it. It must answer 401 to an
	 * anonymous request. The handlers re-read the session from the request
	 * (`auth.authenticate`), as `socialRoutes` does, so it need not set
	 * anything on the context.
	 */
	readonly session?: MiddlewareHandler;
	/**
	 * Present when `janus({ devices })` is wired: the sign-in route reads the
	 * device cookie (named by these options) as the sign-in's `device`, and
	 * sets it again.
	 */
	readonly device?: DeviceCookieOptions;
	/**
	 * What `POST /sign-in` answers once the session cookie is set. Default:
	 * `200 { id }`. A route that also hands the token to a bearer client, or
	 * redirects, answers here.
	 */
	readonly onSignedIn?: (
		c: Context,
		signedIn: SignedIn<{ readonly id: string }>,
	) => Response | Promise<Response>;
}
