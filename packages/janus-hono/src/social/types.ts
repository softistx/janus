/** What `socialRoutes()` takes and what it needs of `auth`. */

import type {
	Authenticated,
	Duration,
	JanusError,
	SecondFactorRequired,
	SignInOptions,
	SocialCompleted,
	SocialFlowStart,
} from '@softistx/janus';
import type { Context, MiddlewareHandler } from 'hono';
import type { DeviceCookieOptions } from '../device';
import type { FreshOptions } from '../fresh';
import type { Auth } from '../session';

/** The part of `auth.social` these routes call: loose on the provider's name, which a path carries. */
export interface SocialSurface {
	start(options: {
		readonly provider: string;
		readonly returnTo?: string;
		readonly type?: string;
	}): Promise<SocialFlowStart>;
	link(
		current: Authenticated<never>,
		options: { readonly provider: string; readonly returnTo?: string },
	): Promise<SocialFlowStart>;
	complete(
		input: {
			readonly callback: URLSearchParams;
			readonly flow: string;
			readonly current?: { readonly user: { readonly id: string } } | null;
		},
		options?: SignInOptions,
	): Promise<SocialCompleted<{ readonly id: string }, SecondFactorRequired>>;
	unlink(
		user: { readonly id: string },
		link: { readonly provider: string; readonly accountId: string },
	): Promise<boolean>;
	readonly cookie: { readonly name: string; clear(): string };
}

/** What `socialRoutes()` takes as `auth`: the `janus()` instance of a type that configures `social`. */
export type SocialAuth = Auth<{
	readonly type: string;
	readonly id: string;
}> & {
	readonly social: SocialSurface;
};

/** What `complete` answers when a second factor is due. */
export type SecondFactorOf<A extends SocialAuth> = Extract<
	Awaited<ReturnType<A['social']['complete']>>,
	{ readonly status: 'secondFactor' }
>;

/** What `socialRoutes()` takes besides `auth`. */
export interface SocialRoutesOptions<A extends SocialAuth> {
	/** The user type, needed only when several types configure `social`. */
	readonly type?: string;
	/**
	 * The callback found a user with a second factor: answer the response that
	 * asks for the code (keep `result.challenge` in a short-lived HttpOnly
	 * cookie). The flow cookie is cleared already. A handler that returns its
	 * own `Response` loses the headers set on `c` (`no-store`, the flow-clear
	 * cookie): set them on that response.
	 */
	readonly onSecondFactor: (
		c: Context,
		result: SecondFactorOf<A>,
	) => Response | Promise<Response>;
	/**
	 * The callback was refused. Default: 302 to the `returnTo` (or
	 * `defaultReturnTo`) with `?socialError=<code>`. `location` is that
	 * redirect, already safe. Never put `error.message` or `error.cause` in
	 * a response: `PROVIDER_ERROR` may carry the provider's raw answer.
	 */
	readonly onRefusal?: (
		c: Context,
		error: JanusError,
		location: string,
	) => Response | Promise<Response>;
	/** Where the visitor lands when the flow carried no (valid) `returnTo`. Default `/`. */
	readonly defaultReturnTo?: string;
	/**
	 * The middleware that authenticates `POST /:provider/link` and
	 * `DELETE /links/...`, when `session(auth, { required: true })` is not it.
	 * It must answer 401 to an anonymous request and set `c.var.session`.
	 */
	readonly session?: MiddlewareHandler;
	/**
	 * Present when `janus({ devices })` is wired: the callback then reads the
	 * device cookie (named by these options) as the sign-in's `device`, and
	 * sets it again. Absent, no device is given, which `janus()` without
	 * `devices` requires.
	 */
	readonly device?: DeviceCookieOptions;
	/** How recent the proof must be to link or unlink; match `social.freshWithin`. Default `'10m'`. */
	readonly freshWithin?: Duration;
	/** The clock given to `janus()`, when it is not the system's. */
	readonly clock?: FreshOptions['clock'];
}
