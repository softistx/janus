/** `social.start` and `social.link`: the two ways a flow begins. */

import { SocialError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import type { Context } from '../context';
import { assertFresh } from '../sessions/fresh';
import type { Authenticated, SocialFlowStart } from '../types';
import { beginFlow, unknownProvider } from './begin';
import { checkReturnTo } from './return-to';
import { parseStepUp } from './step-up-request';
import { startType } from './types-of';

interface Options {
	readonly type?: unknown;
	readonly provider: unknown;
	readonly returnTo?: unknown;
	readonly stepUp?: unknown;
}

/** A sign-in flow for a provider of the type: the URL to send the visitor to, and the cookie. */
export async function startSignIn(
	context: Context,
	options: Options,
): Promise<SocialFlowStart> {
	const where = 'social.start';
	const type = startType(context, options?.type, where);
	if (typeof options.provider !== 'string') {
		throw unknownProvider(options.provider, where);
	}
	return beginFlow(context, type, {
		provider: options.provider,
		returnTo: checkReturnTo(options.returnTo, where),
		userId: null,
		stepUp: parseStepUp(options.stepUp, where),
		where,
	});
}

/**
 * A link flow for the signed-in user: behind a fresh proof (`freshWithin`),
 * and bound to the user, so only they can complete it.
 */
export async function startLink(
	context: Context,
	current: Authenticated<{ readonly id: string; readonly type: string }>,
	options: Omit<Options, 'type'>,
): Promise<SocialFlowStart> {
	const where = 'social.link';
	const type = context.config.types.get(current?.user?.type);
	if (type?.social == null || !isId(current.user.id)) {
		throw new SocialError(
			'SOCIAL_PROVIDER_UNKNOWN',
			`${where}: this user's type configures no social provider`,
		);
	}
	assertFresh(current, type.social.freshWithinMs, context.clock);
	if (typeof options.provider !== 'string') {
		throw unknownProvider(options.provider, where);
	}
	return beginFlow(context, type, {
		provider: options.provider,
		returnTo: checkReturnTo(options.returnTo, where),
		userId: current.user.id,
		stepUp: parseStepUp(options.stepUp, where),
		where,
	});
}
