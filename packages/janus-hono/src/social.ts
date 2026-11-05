import {
	type Authenticated,
	type Duration,
	isReturnTo,
	JanusError,
	type JanusErrorCode,
	type SecondFactorRequired,
	type SignInOptions,
	type SocialCompleted,
	type SocialFlowStart,
} from '@softistx/janus';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { type DeviceCookieOptions, deviceOf } from './device';
import { type FreshOptions, fresh } from './fresh';
import { type Auth, sendSession, session } from './session';
import { localPathOr, withSocialError } from './social-redirect';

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
	 * cookie). The flow cookie is cleared already.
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

const FALLBACK = '/';

/**
 * The codes `complete` refuses a visitor with, answered as a redirect: the nine
 * of `SocialError`, plus the user's own (`USER_INACTIVE`, `EMAIL_UNVERIFIED`)
 * and `STEP_UP_REQUIRED` of a link. Anything else is not the visitor's refusal
 * (`STORE_FAILED` is an outage, the rest a bug) and goes to `app.onError`.
 */
const REFUSALS: ReadonlySet<JanusErrorCode> = new Set<JanusErrorCode>([
	'FLOW_EXPIRED',
	'FLOW_MISMATCH',
	'RETURN_TO_INVALID',
	'PROVIDER_ERROR',
	'SOCIAL_PROVIDER_UNKNOWN',
	'SIGN_UP_DISABLED',
	'EMAIL_NOT_VERIFIED_FOR_LINK',
	'SOCIAL_ACCOUNT_TAKEN',
	'LAST_SIGN_IN_METHOD',
	'USER_INACTIVE',
	'EMAIL_UNVERIFIED',
	'STEP_UP_REQUIRED',
]);

/**
 * The social sign-in routes, as a Hono sub-app to `route()` under a prefix:
 *
 * - `GET /:provider?returnTo=/path` — starts a sign-in: the flow cookie and a
 *   302 to the provider;
 * - `GET /:provider/callback` — completes it: clears the flow cookie (but
 *   keeps it when the callback was refused before the flow was spent, so a
 *   forged callback cannot burn the visitor's flow), sends the session cookie
 *   and 302s to the path the flow was started with; a second factor goes to
 *   `onSecondFactor`; a refusal 302s to that path with `?socialError=<code>`;
 * - `POST /:provider/link` — behind `session()` and `fresh()`: starts linking
 *   an account to the signed-in user, 303 to the provider;
 * - `DELETE /links/:provider/:accountId` — behind the same: unlinks, 204, or
 *   404 for a link that is not the user's.
 *
 * ```ts
 * app.route('/auth/social', socialRoutes(auth, {
 *   onSecondFactor: (c, result) => c.redirect(`/2fa?c=${result.challenge}`),
 * }));
 * ```
 *
 * The callback redirects only for the refusals of a visitor (the nine social
 * codes, `USER_INACTIVE`, `EMAIL_UNVERIFIED`, `STEP_UP_REQUIRED`). Every other
 * error — `STORE_FAILED` first — is thrown to `app.onError`: an outage is 503
 * with `janusErrors()`, never a redirect. A bad `returnTo` or an unknown
 * provider at the *start* is thrown too (400, 404).
 */
export function socialRoutes<const A extends SocialAuth>(
	auth: A,
	options: SocialRoutesOptions<A>,
): Hono {
	const defaultReturnTo = options.defaultReturnTo ?? FALLBACK;
	if (!isReturnTo(defaultReturnTo)) {
		throw new TypeError(
			'socialRoutes: defaultReturnTo must be a path of this site, starting with a single "/"',
		);
	}
	const { social } = auth;
	const typeOption = options.type === undefined ? {} : { type: options.type };
	const signedIn: MiddlewareHandler =
		options.session ?? session(auth, { required: true, ...typeOption });
	const recent: MiddlewareHandler = fresh(options.freshWithin ?? '10m', {
		...(options.clock === undefined ? {} : { clock: options.clock }),
	});

	const authenticate = (c: Context) =>
		auth.authenticate(
			c.req.raw,
			options.type === undefined ? undefined : { type: options.type },
		);

	const app = new Hono();

	app.get('/:provider', async (c) => {
		const returnTo = c.req.query('returnTo');
		const started = await social.start({
			provider: c.req.param('provider'),
			...typeOption,
			...(returnTo === undefined ? {} : { returnTo }),
		});
		return redirectTo(c, started, 302);
	});

	app.get('/:provider/callback', async (c) => {
		const name = social.cookie.name;
		const flow = getCookie(c, name) ?? '';
		// A link flow is completed by the user who started it; for a sign-in
		// the core ignores it.
		const current = await authenticate(c);
		const clearFlow = () =>
			c.header('Set-Cookie', social.cookie.clear(), { append: true });

		let done: Awaited<ReturnType<A['social']['complete']>>;
		try {
			done = (await social.complete(
				{ callback: new URL(c.req.url).searchParams, flow, current },
				options.device === undefined
					? undefined
					: { device: deviceOf(c, options.device) },
			)) as typeof done;
		} catch (error) {
			if (!(error instanceof JanusError) || !REFUSALS.has(error.code)) {
				throw error;
			}
			// Only an error raised before the flow was spent leaves the cookie:
			// the real callback may still come.
			if (error.flowSpent !== false) clearFlow();
			const location = withSocialError(
				localPathOr(error.returnTo, defaultReturnTo),
				error.code,
			);
			return options.onRefusal === undefined
				? c.redirect(location, 302)
				: options.onRefusal(c, error, location);
		}

		clearFlow();
		if (done.status === 'secondFactor') {
			return options.onSecondFactor(c, done as SecondFactorOf<A>);
		}
		if (done.status === 'signedIn')
			sendSession(
				c,
				auth,
				done,
				options.device === undefined ? {} : { device: options.device },
			);
		return c.redirect(localPathOr(done.returnTo, defaultReturnTo), 302);
	});

	app.post('/:provider/link', signedIn, recent, async (c) => {
		const current = await authenticate(c);
		if (current === null) return c.body(null, 401);
		const returnTo = c.req.query('returnTo');
		const started = await social.link(current as Authenticated<never>, {
			provider: c.req.param('provider'),
			...(returnTo === undefined ? {} : { returnTo }),
		});
		return redirectTo(c, started, 303);
	});

	app.delete('/links/:provider/:accountId', signedIn, recent, async (c) => {
		const current = await authenticate(c);
		if (current === null) return c.body(null, 401);
		const unlinked = await social.unlink(current.user, {
			provider: c.req.param('provider'),
			accountId: c.req.param('accountId'),
		});
		return c.body(null, unlinked ? 204 : 404);
	});

	return app;
}

/** The flow cookie and the redirect to the provider. */
function redirectTo(c: Context, started: SocialFlowStart, status: 302 | 303) {
	c.header('Set-Cookie', started.setCookie, { append: true });
	return c.redirect(started.url, status);
}
