/** Which errors of the callback are a visitor's refusal, and the redirect that answers one. */

import { JanusError, type JanusErrorCode } from '@softistx/janus';
import type { Context } from 'hono';
import { localPathOr, withSocialError } from './redirect';
import type { SocialAuth, SocialRoutesOptions } from './types';

/**
 * The codes `complete` refuses a visitor with, answered as a redirect: the ten
 * of `SocialError`, plus the user's own (`USER_INACTIVE`, `EMAIL_UNVERIFIED`)
 * and `STEP_UP_REQUIRED` of a link. Anything else is not the visitor's refusal
 * (`STORE_FAILED` is an outage, the rest a bug) and goes to `app.onError`.
 */
const REFUSALS: ReadonlySet<JanusErrorCode> = new Set<JanusErrorCode>([
	'FLOW_EXPIRED',
	'FLOW_MISMATCH',
	'FLOW_PURPOSE_MISMATCH',
	'RETURN_TO_INVALID',
	'PROVIDER_ERROR',
	'SOCIAL_PROVIDER_UNKNOWN',
	'SOCIAL_STEP_UP_UNMET',
	'SIGN_UP_DISABLED',
	'EMAIL_NOT_VERIFIED_FOR_LINK',
	'SOCIAL_ACCOUNT_TAKEN',
	'LAST_SIGN_IN_METHOD',
	'USER_INACTIVE',
	'EMAIL_UNVERIFIED',
	'STEP_UP_REQUIRED',
]);

/** Whether `error` is one of the visitor's refusals, rather than an outage or a bug. */
export function isRefusal(error: unknown): error is JanusError {
	return error instanceof JanusError && REFUSALS.has(error.code);
}

/**
 * The answer to a refused callback: 302 to the flow's `returnTo` (or the
 * default) with `?socialError=<code>`, or the application's `onRefusal`.
 * The flow cookie is cleared unless the error was raised before the flow was
 * spent: the real callback may still come.
 */
export function refusedResponse<A extends SocialAuth>(
	c: Context,
	error: JanusError,
	flowCookieClear: string,
	options: SocialRoutesOptions<A>,
	defaultReturnTo: string,
): Response | Promise<Response> {
	if (error.flowSpent !== false) {
		c.header('Set-Cookie', flowCookieClear, { append: true });
	}
	const location = withSocialError(
		localPathOr(error.returnTo, defaultReturnTo),
		error.code,
	);
	return options.onRefusal === undefined
		? c.redirect(location, 302)
		: options.onRefusal(c, error, location);
}
