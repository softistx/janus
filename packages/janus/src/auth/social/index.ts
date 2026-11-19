/**
 * Social sign-in: the flows `auth.social` answers (`start.ts`, `complete.ts`,
 * `unlink.ts`), the flow's secret, cookie and binding (`flow-secret.ts`,
 * `flow-cookie-value.ts`, `cookie.ts`), and the one place a provider's
 * failure is caught (`provider-call.ts`).
 *
 * Gathered here from the files beside this one.
 */

import type { Context } from '../context';
import type { Finish } from '../email-sign-in';
import { secondFactorFlows } from '../second-factor/flows';
import type { SocialApi } from '../types';
import { completeFlow } from './complete';
import { socialCookie } from './cookie';
import { startLink, startSignIn } from './start';
import { socialTypes } from './types-of';
import { countLinks, listLinks, unlinkAccount } from './unlink';

export { refuseSocialWithoutSlot } from './wiring';

/** `SocialApi`, degenericised: `janus()` casts it to the typed form once. */
type InternalSocialApi = SocialApi<
	{ readonly id: string; readonly type: string },
	string,
	string
>['social'];

/** The `social` of an instance where some user type configures it. */
export function socialApi(context: Context): InternalSocialApi {
	const finishers = new Map<string, Finish>(
		socialTypes(context).map((type) => [
			type.name,
			secondFactorFlows(context, type, (operation) => operation).finish,
		]),
	);

	return {
		start: (options) => startSignIn(context, options),
		link: (current, options) => startLink(context, current, options),
		complete: (input, options) =>
			completeFlow(context, finishers, input, options) as never,
		unlink: (user, link) => unlinkAccount(context, user, link),
		list: (user) => listLinks(context, user),
		countLinks: (query) => countLinks(context, query),
		cookie: socialCookie(context),
	};
}
