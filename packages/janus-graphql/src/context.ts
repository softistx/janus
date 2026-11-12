/**
 * `ctx.janus`, built once per request by `useJanus()`: a lazy
 * authentication, and the per-request check `can()` and the directives ask
 * through.
 */

import {
	type Clock,
	type Principal,
	type RequestLike,
	systemClock,
} from '@softistx/janus';
import { memoized } from './memo';
import type { SessionCookie } from './renewal';
import type { JanusOnContext } from './types';

/** One check, as `access.can` answers it — loose: the typing is the caller's. */
export type Check = (
	subject: { readonly type: string; readonly id: string } | null,
	permission: string,
	object: { readonly type: string; readonly id: string },
	options?: { readonly ctx?: unknown },
) => Promise<boolean>;

/** A user as this module reads one: the part every user type has. */
type AnyUser = { readonly type: string; readonly id: string };

type LooseAuth = {
	authenticate(
		request: RequestLike,
		options?: { readonly type?: string; readonly apiKey?: boolean },
	): Promise<Principal<AnyUser> | null>;
};

type Built = JanusOnContext<AnyUser, unknown>;

/**
 * The check of each context this module built. A `WeakMap` rather than a
 * property, so the context's own surface stays `user`, `session` and
 * `access`; it is the one place a request's checks pass through, and so the
 * one place a per-request memo of their answers goes.
 */
const checks = new WeakMap<object, { memo: Check; fresh: Check }>();

/** The clock of each context this module built with one: what `@fresh` reads. */
const clocks = new WeakMap<object, Clock>();

/**
 * The answer of `authenticate` for each context this module built — or
 * `undefined` while neither `user()` nor `session()` has been asked, so that
 * reading it never authenticates.
 */
const answers = new WeakMap<
	object,
	() => Promise<Principal<AnyUser> | null> | undefined
>();

/** `auth` as the options give it: an instance, or a function answering one. */
type AuthOrResolver =
	| LooseAuth
	| ((
			ctx: never,
	  ) => LooseAuth | null | undefined | Promise<LooseAuth | null | undefined>);

/**
 * The session cookie of the instance each context authenticated with — set
 * once a resolver has answered, so a renewed session is sent again with the
 * cookie of the instance that renewed it.
 */
const cookies = new WeakMap<object, SessionCookie | undefined>();

/** What `createJanusContext` reads from `useJanus()`'s options. */
export interface ContextOptions {
	readonly auth: AuthOrResolver;
	/** What an `auth` function is called with: the context the request's `ctx` is built from. */
	readonly context?: unknown;
	/** What the resolver's error names: a `request` (HTTP) or a `connection` (graphql-ws). */
	readonly what?: 'request' | 'connection';
	readonly access?: { readonly can: unknown } | undefined;
	readonly type?: string | undefined;
	readonly clock?: Clock | undefined;
	/** Accept an API key beside a session: `authenticate(request, { apiKey: true })`. */
	readonly apiKey?: boolean | undefined;
	/** The call the consumer wrote, named by the no-request `TypeError`. */
	readonly caller?: string;
}

/**
 * `ctx.janus` for one request. `authenticate` runs the first time `user()`
 * or `session()` is asked, once, and its answer — or its failure — is the
 * answer of both from then on.
 *
 * A context with no request — a transport that is not HTTP, or a graphql-ws
 * connection no `janusConnection().onConnect` accepted — answers a
 * `TypeError` from `user()`, not `null`: anonymous is an answer, and nothing
 * here asked.
 */
export function createJanusContext(
	request: RequestLike | undefined,
	options: ContextOptions,
): Built {
	const {
		auth,
		access,
		type,
		clock,
		apiKey,
		caller = 'useJanus()',
		context,
		what = 'request',
	} = options;
	let answer: Promise<Principal<AnyUser> | null>;
	let asked = false;
	const authenticated = () => {
		if (!asked) {
			asked = true;
			answer =
				request === undefined
					? Promise.reject(
							new TypeError(
								`${caller}: the GraphQL context has no request to authenticate — build the context from an HTTP request, or accept a graphql-ws connection with janusConnection().onConnect`,
							),
						)
					: instanceOf(auth, context, caller, janus, what).then((instance) =>
							instance.authenticate(request, {
								...(type === undefined ? {} : { type }),
								...(apiKey === true ? { apiKey: true } : {}),
							}),
						);
		}
		return answer;
	};

	const janus: object = Object.freeze({
		user: () => authenticated().then((current) => current?.user ?? null),
		session: () => authenticated().then((current) => current?.session ?? null),
		// Only when `apiKey: true`: a context without it keeps its three keys.
		...(apiKey === true
			? {
					principal: () => authenticated(),
					apiKey: () =>
						authenticated().then((current) =>
							current?.via === 'apiKey' ? current.apiKey : null,
						),
				}
			: {}),
		...(access === undefined ? {} : { access }),
	});
	if (access !== undefined) {
		const can = access.can as Check;
		checks.set(janus, {
			memo: memoized(access),
			fresh: (...args) => can.apply(access, args),
		});
	}
	if (clock !== undefined) clocks.set(janus, clock);
	answers.set(janus, () => (asked ? answer : undefined));
	return janus as unknown as Built;
}

/**
 * The instance that serves a request: `auth` itself, or what the function
 * given as `auth` answers for `context`. A function that answers none, or
 * something that is not what `janus()` answered, is a `TypeError`; one that
 * throws or rejects is its own error, unchanged.
 */
export async function resolveAuth(
	auth: AuthOrResolver,
	context: unknown,
	caller: string,
	what: 'request' | 'connection' = 'request',
): Promise<LooseAuth> {
	if (typeof auth !== 'function') return auth;
	const instance = await (auth as (ctx: unknown) => unknown)(context);
	if (instance === null || instance === undefined) {
		throw new TypeError(
			`${caller}: the auth resolver answered no janus() instance for this ${what} — return what janus() answered, or ${
				what === 'request'
					? 'throw to refuse the request'
					: 'throw to refuse it'
			}`,
		);
	}
	if (
		typeof (instance as { readonly authenticate?: unknown }).authenticate !==
		'function'
	) {
		throw new TypeError(
			`${caller}: the auth resolver answered something that is not what janus() answered`,
		);
	}
	return instance as LooseAuth;
}

async function instanceOf(
	auth: AuthOrResolver,
	context: unknown,
	caller: string,
	janus: object,
	what: 'request' | 'connection',
): Promise<LooseAuth> {
	const instance = await resolveAuth(auth, context, caller, what);
	cookies.set(janus, (instance as { readonly cookie?: SessionCookie }).cookie);
	return instance;
}

/** The session cookie of the instance `janus` authenticated with, once it did. */
export function cookieOfContext(janus: object): SessionCookie | undefined {
	return cookies.get(janus);
}

/**
 * What `authenticate` answered for `janus`'s request, or `undefined` when it
 * never ran — nothing asked `user()` or `session()`, or the context was not
 * built here. Never runs it.
 */
export function answerOf(
	janus: object,
): Promise<Principal<AnyUser> | null> | undefined {
	return answers.get(janus)?.();
}

/**
 * The clock `@fresh` and `requireFresh()` read the time from: the one given
 * to `useJanus({ clock })`, or the system's.
 */
export function clockOf(janus: object): Clock {
	return clocks.get(janus) ?? systemClock;
}

/**
 * The check `ctx.janus` answers through: the one its context was built
 * with — `access.can`, memoized for the request (`memo.ts`) — or
 * `access.can` itself for a context built by hand. `null` when it has no
 * `access` at all.
 *
 * `fresh` skips the memo: a subscription is one request whose checks run
 * again on every event, and must see a `revoke()` made since it started.
 */
export function checkOf(janus: object, fresh = false): Check | null {
	const built = checks.get(janus);
	if (built !== undefined) return fresh ? built.fresh : built.memo;
	const access = (janus as { readonly access?: { readonly can?: unknown } })
		.access;
	return typeof access?.can === 'function' ? (access.can as Check) : null;
}

/**
 * `ctx.janus`, or a wiring `TypeError` naming `caller` when nothing put it
 * there: `useJanus()` is missing from the plugins.
 */
export function janusOf(ctx: unknown, caller: string): Built {
	const janus = (ctx as { readonly janus?: Built } | null)?.janus;
	if (janus === undefined || typeof janus.user !== 'function') {
		throw new TypeError(
			`${caller}: ctx.janus is not set — add useJanus({ auth }) to the plugins`,
		);
	}
	return janus;
}
