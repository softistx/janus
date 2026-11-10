/** The social sign-in routes: one named handler per route, assembled by `socialRoutes()`. */

import {
	type Authenticated,
	isReturnTo,
	type SocialFlowStart,
} from '@softistx/janus';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { deviceOf } from '../device';
import { fresh } from '../fresh';
import { noStore } from '../no-store';
import { sendSession, session } from '../session';
import { localPathOr } from './redirect';
import { isRefusal, refusedResponse } from './refusals';
import type { SecondFactorOf, SocialAuth, SocialRoutesOptions } from './types';

const FALLBACK = '/';

/** What every handler needs, resolved once by `socialRoutes()`. */
interface Wiring<A extends SocialAuth> {
	readonly auth: A;
	readonly options: SocialRoutesOptions<A>;
	readonly defaultReturnTo: string;
	/** `{ type }` when the application named one, else nothing. */
	readonly typeOption: { readonly type?: string };
	authenticate(c: Context): ReturnType<A['authenticate']>;
}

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
	const typeOption = options.type === undefined ? {} : { type: options.type };
	const wiring: Wiring<A> = {
		auth,
		options,
		defaultReturnTo,
		typeOption,
		authenticate: (c) =>
			auth.authenticate(
				c.req.raw,
				options.type === undefined ? undefined : typeOption,
			) as ReturnType<A['authenticate']>,
	};
	const signedIn: MiddlewareHandler =
		options.session ?? session(auth, { required: true, ...typeOption });
	const recent: MiddlewareHandler = fresh(options.freshWithin ?? '10m', {
		...(options.clock === undefined ? {} : { clock: options.clock }),
	});

	return new Hono()
		.get('/:provider', startHandler(wiring))
		.get('/:provider/callback', callbackHandler(wiring))
		.post('/:provider/link', signedIn, recent, linkHandler(wiring))
		.delete(
			'/links/:provider/:accountId',
			signedIn,
			recent,
			unlinkHandler(wiring),
		);
}

/** `GET /:provider`: the flow cookie and a 302 to the provider. */
function startHandler<A extends SocialAuth>({ auth, typeOption }: Wiring<A>) {
	return async (c: Context) => {
		const returnTo = c.req.query('returnTo');
		const started = await auth.social.start({
			provider: c.req.param('provider') ?? '',
			...typeOption,
			...(returnTo === undefined ? {} : { returnTo }),
		});
		return redirectTo(c, started, 302);
	};
}

/** `GET /:provider/callback`: completes the flow, then answers by what it decided. */
function callbackHandler<A extends SocialAuth>(wiring: Wiring<A>) {
	const { auth, options, defaultReturnTo } = wiring;
	const { social } = auth;
	return async (c: Context) => {
		const flow = getCookie(c, social.cookie.name) ?? '';
		// A link flow is completed by the user who started it; for a sign-in
		// the core ignores it.
		const current = await wiring.authenticate(c);

		let done: Awaited<ReturnType<A['social']['complete']>>;
		try {
			done = (await social.complete(
				{ callback: new URL(c.req.url).searchParams, flow, current },
				options.device === undefined
					? undefined
					: { device: deviceOf(c, options.device) },
			)) as typeof done;
		} catch (error) {
			if (!isRefusal(error)) throw error;
			return refusedResponse(
				c,
				error,
				social.cookie.clear(),
				options,
				defaultReturnTo,
			);
		}

		c.header('Set-Cookie', social.cookie.clear(), { append: true });
		// a session cookie or a second-factor challenge may follow: never cached
		noStore(c);
		if (done.status === 'secondFactor') {
			return options.onSecondFactor(c, done as SecondFactorOf<A>);
		}
		if (done.status === 'signedIn') {
			sendSession(
				c,
				auth,
				done,
				options.device === undefined ? {} : { device: options.device },
			);
		}
		return c.redirect(localPathOr(done.returnTo, defaultReturnTo), 302);
	};
}

/** `POST /:provider/link`: starts linking an account to the signed-in user, 303 to the provider. */
function linkHandler<A extends SocialAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.authenticate(c);
		if (current === null) return c.body(null, 401);
		const returnTo = c.req.query('returnTo');
		const started = await wiring.auth.social.link(
			current as Authenticated<never>,
			{
				provider: c.req.param('provider') ?? '',
				...(returnTo === undefined ? {} : { returnTo }),
			},
		);
		return redirectTo(c, started, 303);
	};
}

/** `DELETE /links/:provider/:accountId`: unlinks, 204, or 404 for a link that is not the user's. */
function unlinkHandler<A extends SocialAuth>(wiring: Wiring<A>) {
	return async (c: Context) => {
		const current = await wiring.authenticate(c);
		if (current === null) return c.body(null, 401);
		const unlinked = await wiring.auth.social.unlink(current.user, {
			provider: c.req.param('provider') ?? '',
			accountId: c.req.param('accountId') ?? '',
		});
		return c.body(null, unlinked ? 204 : 404);
	};
}

/** The flow cookie and the redirect to the provider, `no-store`: the flow is a secret. */
function redirectTo(c: Context, started: SocialFlowStart, status: 302 | 303) {
	noStore(c);
	c.header('Set-Cookie', started.setCookie, { append: true });
	return c.redirect(started.url, status);
}
