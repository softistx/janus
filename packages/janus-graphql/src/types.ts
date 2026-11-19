/**
 * The public types: what `useJanus()` takes, and what it puts on the
 * GraphQL context. Nothing here runs.
 */

import type {
	ApiKey,
	Clock,
	Principal,
	ServiceKeyAuthenticated,
	Session,
	SharedApi,
} from '@softistx/janus';
import type { PermissionWiringOf } from './wiring';

/**
 * Anything `janus()` answered: the part of it this package calls. `cookie`
 * is what `useJanus()` sends a renewed session again with; an `auth` without
 * one — a wrapper of your own — sends none.
 */
export type Auth<U extends { readonly type: string }> = Pick<
	SharedApi<U>,
	'authenticate' | 'types'
> &
	Partial<Pick<SharedApi<U>, 'cookie'>>;

/** The users an `auth` instance knows, as a union narrowed by `user.type`. */
export type UserOfAuth<A> = A extends Auth<infer U> ? U : never;

/**
 * What a resolver given as `useJanus({ auth })` is called with: the context
 * the request's `ctx` is built from — `request` over HTTP, `extra` and
 * `connectionParams` over graphql-ws.
 */
export type AuthContext = { readonly request?: Request } & Readonly<
	Record<string, unknown>
>;

/**
 * `auth` as `useJanus()` and `janusConnection()` take it: what `janus()`
 * answered, or a function of the request's context (`Ctx`) answering the
 * instance that serves it — `null` for none. Called once per context, the
 * first time `user()` or `session()` asks.
 */
export type AuthSource<A, Ctx = AuthContext> =
	| A
	| ((ctx: Ctx) => A | null | undefined | Promise<A | null | undefined>);

/**
 * What `useJanus()` takes. `loaders` and `conditions` are what `@permission`
 * needs beside `access`, typed from its model — see `Loaders` and
 * `Conditions`.
 */
export type JanusOptions<
	A,
	P,
	T extends string,
	K extends boolean | 'service' = false,
> = {
	/**
	 * What `janus()` answered — or a function of the request's context
	 * answering the instance that serves it, to serve several issuers from one
	 * server. See {@link AuthSource}.
	 */
	readonly auth: AuthSource<A>;
	/**
	 * The user types the schema's directives may name, when `auth` is a
	 * function (there is no instance to read `types` from at start-up). Left
	 * out, a `type:` of a directive is not checked against any. Ignored
	 * with an instance, whose own `types` are used.
	 */
	readonly types?: readonly UserOfAuth<A>['type'][];
	/**
	 * What `permissions()` answered: `ctx.janus.access`, what `can()` and
	 * `@permission` ask. Absent, the context has no `access`, and `can()` does
	 * not compile.
	 */
	readonly access?: P;
	/** Only a user of this type is authenticated here; any other is anonymous. */
	readonly type?: T;
	/**
	 * The clock `@fresh` and `requireFresh()` read: the one given to
	 * `janus()`, when it is not the system's — `fixedClock` in a spec.
	 */
	readonly clock?: Clock;
	/**
	 * Accept an API key beside a session (`authenticate(request, { apiKey:
	 * true })`; needs `janus({ apiKeys })`). `ctx.janus` then also has
	 * `principal()` and `apiKey()`. Off by default: a request that presented a
	 * key is anonymous, and `session()` is never `null` for a signed-in user.
	 *
	 * With it on, `session()` is `null` for a key, so a resolver that reads
	 * `session()` must expect it; `@fresh` refuses a key.
	 *
	 * `'service'` does the same and also accepts an object's **service key**
	 * (`authenticate(request, { apiKey: true, service: true })`; needs
	 * `janus({ apiKeys: { service } })`): `principal()` then may answer
	 * `via: 'serviceKey'`, with no user (`user()` is `null`) and its owner in
	 * `bound`. Without `'service'` a service key is anonymous.
	 */
	readonly apiKey?: K;
} & PermissionWiringOf<
	P,
	{
		readonly janus: JanusOnContext<
			Extract<UserOfAuth<A>, { readonly type: T }>,
			P,
			K
		>;
	}
>;

/**
 * `ctx.janus`, one per request.
 *
 * `user()` and `session()` call `auth.authenticate` on the request the first
 * time either is asked, and never when neither is: a query that reads no
 * guarded field costs no store call. Both share that one answer.
 */
export type JanusOnContext<U, P, K extends boolean | 'service' = false> = {
	/**
	 * Who the request belongs to, or `null` for an anonymous one. **An outage
	 * is not anonymous**: a store that cannot answer rejects with
	 * `STORE_FAILED`, answered 503.
	 */
	user(): Promise<U | null>;
	/** The session the request presented, or `null` for an anonymous one. */
	session(): Promise<Session | null>;
} & ([K] extends ['service']
	? {
			/**
			 * Whoever the request belongs to — a session, a user's key or a
			 * service key, narrowed on `via` — or `null` for an anonymous one.
			 * Shares `user()`'s answer.
			 */
			principal(): Promise<Principal<U> | ServiceKeyAuthenticated | null>;
			/** The key the request presented, a service key's included, or `null`. */
			apiKey(): Promise<ApiKey | null>;
		}
	: [K] extends [true]
		? {
				/**
				 * Whoever the request belongs to — a session or an API key, narrowed
				 * on `via` — or `null` for an anonymous one. Shares `user()`'s answer.
				 */
				principal(): Promise<Principal<U> | null>;
				/** The key the request presented, or `null` for a session or no one. */
				apiKey(): Promise<ApiKey | null>;
			}
		: unknown) &
	([P] extends [undefined] ? unknown : { readonly access: P });

/**
 * The context `useJanus()` adds to, for your resolvers:
 * `YogaInitialContext & JanusContext<typeof auth, typeof access>`.
 *
 * `T` narrows the user to the types `useJanus({ type })` was given.
 */
export type JanusContext<
	A,
	P = undefined,
	T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	K extends boolean | 'service' = false,
> = {
	readonly janus: JanusOnContext<
		Extract<UserOfAuth<A>, { readonly type: T }>,
		P,
		K
	>;
};
