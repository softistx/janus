import {
	type Clock,
	type Duration,
	type Principal,
	parseDuration,
	type Session,
	StepUpRequiredError,
	systemClock,
} from '@softistx/janus';
import type { MiddlewareHandler } from 'hono';

/** What `fresh()` takes besides `maxAge`. */
export interface FreshOptions {
	/** The clock given to `janus()`, when it is not the system's: `fixedClock` in a spec. */
	readonly clock?: Clock;
}

/**
 * The middleware that lets a route run only for a session that proved who
 * it is less than `maxAge` ago — signed in, or confirmed by
 * `auth.stepUp.confirm`, since. Behind `session(auth)`, which sets
 * `c.var.session`:
 *
 * ```ts
 * app.delete('/account', session(auth, { required: true }), fresh('10m'), deleteAccount);
 * ```
 *
 * A session older than that throws `STEP_UP_REQUIRED`, which `janusErrors()`
 * answers 403 with `{ code: 'STEP_UP_REQUIRED' }`: the client asks for a
 * step-up, then sends the request again. An anonymous request is answered
 * 401, with no body, as `session(auth, { required: true })` answers it.
 *
 * **A key is never fresh**: behind `session(auth, { apiKey: true })`, a
 * request that presented an API key throws `STEP_UP_REQUIRED` with
 * `reason: 'apiKey'` (a 403 `{ code: 'STEP_UP_REQUIRED' }`) — a step-up cannot
 * make a key fresh, so the client must use a signed-in session.
 *
 * A `maxAge` that is not a duration is a `TypeError` here, when the app is
 * wired — not on the first request.
 * No `session()` before it is a `TypeError` at the first request — a
 * wiring error, not an anonymous 401 — as for `permission()`.
 */
export function fresh(
	maxAge: Duration,
	options: FreshOptions = {},
): MiddlewareHandler<{
	// biome-ignore lint/style/useNamingConvention: Hono's `Env` names the key, not us.
	Variables: {
		session: Session | null;
		principal?: Principal<{ readonly id: string }> | null;
	};
}> {
	const maxAgeMs = parseDuration(maxAge, 'fresh: maxAge');
	return async (c, next) => {
		const current = c.var.session;
		if (current === undefined) {
			throw new TypeError(
				'fresh(): c.var.session is not set — put session(auth) before it',
			);
		}
		const principal = c.var.principal;
		if (principal?.via === 'apiKey') {
			throw new StepUpRequiredError(
				'fresh(): an API key is never fresh — the caller needs a signed-in session',
				{ userId: principal.apiKey.userId, reason: 'apiKey' },
			);
		}
		if (current === null) return c.body(null, 401);
		// `assertFresh`'s rule, with a message naming the call written here.
		const now = (options.clock ?? systemClock).now().getTime();
		if (now - current.authenticatedAt.getTime() >= maxAgeMs) {
			throw new StepUpRequiredError(
				'fresh(): the session proved who it is longer ago than maxAge — confirm with a step-up',
				{ userId: current.userId },
			);
		}
		await next();
		return undefined;
	};
}
