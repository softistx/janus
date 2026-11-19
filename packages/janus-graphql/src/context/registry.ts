import {
	type Clock,
	type Principal,
	type ServiceKeyAuthenticated,
	systemClock,
} from '@softistx/janus';
import type { SessionCookie } from '../renewal';
import type { JanusOnContext } from '../types';

/** One check, as `access.can` answers it — loose: the typing is the caller's. */
export type Check = (
	subject: { readonly type: string; readonly id: string } | null,
	permission: string,
	object: { readonly type: string; readonly id: string },
	options?: { readonly ctx?: unknown },
) => Promise<boolean>;

/** A user as this module reads one: the part every user type has. */
export type AnyUser = { readonly type: string; readonly id: string };

export type Built = JanusOnContext<AnyUser, unknown>;

/**
 * The check of each context this module built. A `WeakMap` rather than a
 * property, so the context's own surface stays `user`, `session` and
 * `access`; it is the one place a request's checks pass through, and so the
 * one place a per-request memo of their answers goes.
 */
export const checks = new WeakMap<object, { memo: Check; fresh: Check }>();

/** The clock of each context this module built with one: what `@fresh` reads. */
export const clocks = new WeakMap<object, Clock>();

/**
 * The answer of `authenticate` for each context this module built — or
 * `undefined` while neither `user()` nor `session()` has been asked, so that
 * reading it never authenticates.
 */
export const answers = new WeakMap<
	object,
	() => Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null> | undefined
>();

/**
 * The session cookie of the instance each context authenticated with — set
 * once a resolver has answered, so a renewed session is sent again with the
 * cookie of the instance that renewed it.
 */
export const cookies = new WeakMap<object, SessionCookie | undefined>();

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
): Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null> | undefined {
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
