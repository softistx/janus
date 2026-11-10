import type { ApiKey, Principal, Session, SharedApi } from '@softistx/janus';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { type DeviceCookieOptions, sendDevice } from './device';
import { noStore } from './no-store';

/** Anything `janus()` answered: the part of it this package calls. */
export type Auth<U extends { readonly type: string }> = Pick<
	SharedApi<U>,
	'authenticate' | 'signOut' | 'cookie'
>;

/** The users an `auth` instance knows, as a union narrowed by `user.type`. */
export type UserOfAuth<A> = A extends Auth<infer U> ? U : never;

/**
 * What `session()` sets on the context: `c.var.user` and `c.var.session`,
 * both `null` for an anonymous request unless the route requires a user.
 *
 * `new Hono<SessionEnv<typeof auth>>()` types every route of an app that
 * wires `app.use(session(auth))` once.
 */
export type SessionEnv<
	A,
	T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	Required extends boolean = false,
> = {
	// biome-ignore lint/style/useNamingConvention: Hono's `Env` names the key, not us.
	Variables: Required extends true
		? {
				user: Extract<UserOfAuth<A>, { readonly type: T }>;
				session: Session;
			}
		: {
				user: Extract<UserOfAuth<A>, { readonly type: T }> | null;
				session: Session | null;
			};
};

/**
 * What `session(auth, { apiKey: true })` sets: `c.var.user` of whoever was
 * authenticated, and beside them `c.var.principal` (narrow on `via`),
 * `c.var.apiKey` (`null` for a session) and `c.var.session` — **`null` for a
 * key**, which has none. Read `c.var.principal.via` before `c.var.session`.
 */
export type PrincipalEnv<
	A,
	T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	Required extends boolean = false,
> = {
	// biome-ignore lint/style/useNamingConvention: Hono's `Env` names the key, not us.
	Variables: Required extends true
		? {
				user: Extract<UserOfAuth<A>, { readonly type: T }>;
				session: Session | null;
				principal: Principal<Extract<UserOfAuth<A>, { readonly type: T }>>;
				apiKey: ApiKey | null;
			}
		: {
				user: Extract<UserOfAuth<A>, { readonly type: T }> | null;
				session: Session | null;
				principal: Principal<
					Extract<UserOfAuth<A>, { readonly type: T }>
				> | null;
				apiKey: ApiKey | null;
			};
};

export interface SessionOptions<T extends string> {
	/** Only a user of this type is authenticated here; any other is anonymous. */
	readonly type?: T;
	/**
	 * `true`: an anonymous request is answered 401, with no body, and the
	 * route never runs — so `c.var.user` is never `null` in it. Only a literal
	 * `true` types it so: a computed `boolean` leaves `c.var.user` nullable.
	 */
	readonly required?: boolean;
	/**
	 * `true`: a bearer shaped like an API key is accepted too, and the route
	 * runs for the key's user. Opt-in per route group — a key reaches only
	 * the routes behind a `session(auth, { apiKey: true })`. Sets
	 * `c.var.principal` and `c.var.apiKey`; `c.var.session` is `null` for a
	 * key. Needs `janus({ apiKeys })`, a `TypeError` at the first request
	 * otherwise. Only a literal `true` types the extra variables.
	 */
	readonly apiKey?: boolean;
}

/**
 * The middleware that reads who a request belongs to — `auth.authenticate`
 * on the request — and sets `c.var.user` and `c.var.session`.
 *
 * With `apiKey: true` a key-shaped bearer is accepted as well, and
 * `c.var.principal` / `c.var.apiKey` say which one it was (see `PrincipalEnv`).
 *
 * **An outage is not anonymous**: a store that cannot answer rejects with
 * `STORE_FAILED`, and this middleware lets it through to `app.onError` —
 * `janusErrors()` answers it 503, never 401.
 *
 * A session renewed in passing is sent again as a cookie, after the route
 * ran — but only to a request that presented it as one: a client that sends
 * `Authorization: Bearer` is not handed a cookie it never asked for. And
 * never over a session cookie the route set itself — `sendSession` after a
 * sign-in, `signOut`'s clearing — which a browser would otherwise overwrite.
 */
export function session<
	A extends Auth<{ readonly type: string }>,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
>(
	auth: A,
	options: SessionOptions<T> & {
		readonly required: true;
		readonly apiKey: true;
	},
): MiddlewareHandler<PrincipalEnv<A, T, true>>;
export function session<
	A extends Auth<{ readonly type: string }>,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
>(
	auth: A,
	options: SessionOptions<T> & { readonly apiKey: true },
): MiddlewareHandler<PrincipalEnv<A, T>>;
export function session<
	A extends Auth<{ readonly type: string }>,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
>(
	auth: A,
	options: SessionOptions<T> & {
		readonly required: true;
		readonly apiKey?: false;
	},
): MiddlewareHandler<SessionEnv<A, T, true>>;
export function session<
	A extends Auth<{ readonly type: string }>,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
>(
	auth: A,
	options?: SessionOptions<T> & {
		readonly required?: false;
		readonly apiKey?: false;
	},
): MiddlewareHandler<SessionEnv<A, T>>;
export function session<
	A extends Auth<{ readonly type: string }>,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
>(auth: A, options: SessionOptions<T>): MiddlewareHandler<SessionEnv<A, T>>;
export function session(
	auth: Auth<{ readonly type: string }>,
	options: SessionOptions<string> = {},
): MiddlewareHandler {
	return async (c, next) => {
		const type = options.type === undefined ? {} : { type: options.type };
		const current =
			options.apiKey === true
				? await auth.authenticate(c.req.raw, { ...type, apiKey: true })
				: await auth.authenticate(
						c.req.raw,
						options.type === undefined ? undefined : { type: options.type },
					);

		if (current === null && options.required === true) {
			return c.body(null, 401);
		}
		c.set('user', current?.user ?? null);
		c.set('session', current?.session ?? null);
		if (options.apiKey === true) {
			c.set('principal', current);
			c.set('apiKey', current?.via === 'apiKey' ? current.apiKey : null);
		}

		await next();

		// The route's own cookie wins: a sign-in or a sign-out behind this
		// middleware must not be undone by the session it replaced.
		const name = `${auth.cookie.name}=`;
		if (
			current?.via !== 'apiKey' &&
			current?.renewed === true &&
			getCookie(c, auth.cookie.name) === current.token &&
			!c.res.headers.getSetCookie().some((value) => value.startsWith(name))
		) {
			sendSession(c, auth, current);
		}
		return undefined;
	};
}

/** What `sendSession` takes besides: the device cookie's options. */
export interface SendSessionOptions {
	readonly device?: DeviceCookieOptions;
}

/**
 * Sends the session cookie — after `signUp`, `signIn`, or anything else that
 * answered a session token and its session — and answers the user. Appends: a
 * cookie set before stays. The response says `Cache-Control: no-store`: it
 * carries a session token. `session()` calls it for a renewal too, and only
 * then.
 *
 * When the answer carries a `deviceToken` — the sign-in was given a
 * `device` — the device cookie is set too, or set again so it lasts another
 * four hundred days.
 *
 * ```ts
 * const signedIn = await auth.signIn({ email, password }, { device: deviceOf(c) });
 * const user = sendSession(c, auth, signedIn);
 * return c.json({ id: user.id }); // the token is in the cookie, never in the body
 * ```
 */
export function sendSession<U>(
	c: Context,
	auth: Pick<Auth<{ readonly type: string }>, 'cookie'>,
	signedIn: {
		readonly token: string;
		readonly session: Session;
		readonly user: U;
		readonly deviceToken?: string | null;
	},
	options: SendSessionOptions = {},
): U {
	noStore(c);
	c.header(
		'Set-Cookie',
		auth.cookie.serialize(signedIn.token, signedIn.session),
		{
			append: true,
		},
	);
	if (typeof signedIn.deviceToken === 'string') {
		sendDevice(c, signedIn.deviceToken, options.device);
	}
	return signedIn.user;
}

/**
 * Revokes the session the request presents and clears the cookie — cleared
 * whatever the answer, so a browser holding a stale cookie drops it too.
 * `false` when the request presented no session, or an unknown one.
 */
export async function signOut(
	c: Context,
	auth: Pick<Auth<{ readonly type: string }>, 'signOut' | 'cookie'>,
): Promise<boolean> {
	const revoked = await auth.signOut(c.req.raw);
	c.header('Set-Cookie', auth.cookie.clear(), { append: true });
	return revoked;
}
