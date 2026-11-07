import type { Session } from '@softistx/janus';
import type {
	CheckableOf,
	ModelConfig,
	ObjectTypeOf,
	Permissions,
} from '@softistx/janus/permissions';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import {
	type PasskeyAuth,
	type PasskeyRoutesOptions,
	type PasskeyTypeApi,
	type PasskeyTypeNames,
	passkeyRoutes,
} from './passkeys';
import {
	type Awaitable,
	type ObjectData,
	type OptionsArgs,
	permission,
} from './permission';
import { provide } from './provide';
import {
	type Auth,
	type PrincipalEnv,
	type SendSessionOptions,
	type SessionEnv,
	type SessionOptions,
	sendSession,
	session,
	signOut,
	type UserOfAuth,
} from './session';
import {
	type SocialAuth,
	type SocialRoutesOptions,
	socialRoutes,
} from './social';

/** `session(auth, options?)`, with `auth` bound: the same three forms. */
export interface BoundSession<A> {
	<const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type']>(
		options: SessionOptions<T> & {
			readonly required: true;
			readonly apiKey: true;
		},
	): MiddlewareHandler<PrincipalEnv<A, T, true>>;
	<const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type']>(
		options: SessionOptions<T> & { readonly apiKey: true },
	): MiddlewareHandler<PrincipalEnv<A, T>>;
	<const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type']>(
		options: SessionOptions<T> & {
			readonly required: true;
			readonly apiKey?: false;
		},
	): MiddlewareHandler<SessionEnv<A, T, true>>;
	<const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type']>(
		options?: SessionOptions<T> & {
			readonly required?: false;
			readonly apiKey?: false;
		},
	): MiddlewareHandler<SessionEnv<A, T>>;
	<const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type']>(
		options: SessionOptions<T>,
	): MiddlewareHandler<SessionEnv<A, T>>;
}

/** `permission(access, …)`, with `access` bound. */
export type BoundPermission<C extends ModelConfig> = <
	const T extends ObjectTypeOf<C>,
	const P extends CheckableOf<C, T>,
	O extends ObjectData<C, T>,
>(
	permission: P,
	type: T,
	load: (c: Context) => Awaitable<O | null>,
	...options: OptionsArgs<C, T, P, O>
) => MiddlewareHandler<{
	// biome-ignore lint/style/useNamingConvention: Hono's `Env` names the key, not us.
	Variables: { object: O };
}>;

/** The functions of this package that take `auth`, with `auth` bound. */
export interface BoundAuth<A> {
	readonly session: BoundSession<A>;
	/** `sendSession(c, auth, signedIn, options?)`: sets the cookies, answers the user. */
	readonly sendSession: <U>(
		c: Context,
		signedIn: {
			readonly token: string;
			readonly session: Session;
			readonly user: U;
			readonly deviceToken?: string | null;
		},
		options?: SendSessionOptions,
	) => U;
	/** `signOut(c, auth)`. */
	readonly signOut: (c: Context) => Promise<boolean>;
}

/** `socialRoutes(auth, options)`, with `auth` bound: present when `auth` configures `social`. */
export interface BoundSocial<A extends SocialAuth> {
	readonly socialRoutes: (options: SocialRoutesOptions<A>) => Hono;
}

/**
 * `passkeyRoutes(auth, options?)`, with `auth` bound: present when `auth`
 * configures `passkeys`. With several user types the `type` is required and
 * names one that does.
 */
export type BoundPasskeys<A> = A extends PasskeyTypeApi
	? { readonly passkeyRoutes: (options?: PasskeyRoutesOptions) => Hono }
	: [PasskeyTypeNames<A>] extends [never]
		? unknown
		: {
				readonly passkeyRoutes: <const T extends PasskeyTypeNames<A>>(
					options: PasskeyRoutesOptions<T> & { readonly type: T },
				) => Hono;
			};

/** What `bindJanus()` takes: the `janus()` instance, the `permissions()` one, or both. */
export interface Bindable {
	readonly auth?: Auth<{ readonly type: string }>;
	/** What `permission()` takes: a `permissions()` instance, or its `can`. */
	readonly access?: { readonly can: unknown };
}

/**
 * What `bindJanus(instances)` answers: `provide()` always; `session`,
 * `sendSession` and `signOut` with `auth`, `socialRoutes` when it configures `social`, `passkeyRoutes` when it configures `passkeys`; `permission` with `access`.
 */
export type Bound<I extends Bindable> = {
	/** `provide(instances)`: every instance bound, on the context. */
	readonly provide: () => MiddlewareHandler<{
		// biome-ignore lint/style/useNamingConvention: Hono's `Env` names the key, not us.
		Variables: { [K in keyof I & keyof Bindable]: I[K] };
	}>;
} & (I['auth'] extends Auth<{ readonly type: string }>
	? BoundAuth<I['auth']> &
			(I['auth'] extends SocialAuth ? BoundSocial<I['auth']> : unknown) &
			BoundPasskeys<I['auth']>
	: unknown) &
	(I['access'] extends Pick<Permissions<infer C>, 'can'>
		? { readonly permission: BoundPermission<C> }
		: unknown);

/**
 * This package's functions with the instances bound once, so no route
 * repeats them:
 *
 * ```ts
 * const j = bindJanus({ auth, access });
 * const app = new Hono()
 *   .use(j.session(), j.provide())
 *   .get('/records/:id', j.permission('view', 'record', recordOf), (c) => c.json(c.var.object));
 * ```
 *
 * The same functions, typed the same way: `j.session({ required: true })` is
 * `session(auth, { required: true })`. Only what is given is bound — a
 * `permission` without `access` is absent from the type.
 */
export function bindJanus<const I extends Bindable>(instances: I): Bound<I> {
	const { auth, access } = instances;
	const bound: Record<string, unknown> = {
		provide: () => provide(instances),
	};
	if (auth !== undefined) {
		bound['session'] = (options: SessionOptions<string> = {}) =>
			session(auth, options);
		bound['sendSession'] = (
			c: Context,
			signedIn: Parameters<typeof sendSession>[2],
			options?: SendSessionOptions,
		) => sendSession(c, auth, signedIn, options);
		bound['signOut'] = (c: Context) => signOut(c, auth);
		if ('social' in auth) {
			const social = auth as SocialAuth;
			bound['socialRoutes'] = (options: SocialRoutesOptions<SocialAuth>) =>
				socialRoutes(social, options);
		}
		// No runtime marker tells that `janus()` was given `passkeys`: the core
		// builds `auth.passkeys` for every type and throws on use. The types gate
		// `passkeyRoutes`; at runtime `passkeyRoutes()` refuses an `auth` or a
		// `type` with no surface, with a TypeError.
		bound['passkeyRoutes'] = (options?: PasskeyRoutesOptions) =>
			passkeyRoutes(auth as PasskeyAuth & PasskeyTypeApi, options);
	}
	if (access !== undefined) {
		const guard = permission as unknown as (
			access: object,
			...rest: unknown[]
		) => MiddlewareHandler;
		bound['permission'] = (...rest: unknown[]) => guard(access, ...rest);
	}
	return bound as Bound<I>;
}
