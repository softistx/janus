/**
 * Starting a flow, for a sign-in and for a link: the provider's URL, the flow
 * token in the store, and the cookie's value. What `social.start` and
 * `social.link` share.
 */

import { SocialError } from '../../errors/janus-error';
import { type Id, mintId } from '../../ids/id';
import type { ResolvedType, SocialStepUpRequest } from '../config';
import type { Context } from '../context';
import { issueOneTime } from '../one-time';
import { mintSecret } from '../secrets';
import type { SocialFlowStart } from '../types';
import { socialCookie } from './cookie';
import { packFlow } from './flow-cookie-value';
import { bindingOf, deriveFlow, type FlowMeta } from './flow-secret';
import { callProvider } from './provider-call';

/**
 * Issues a flow of `type` for `provider`. `userId` is the user a link flow
 * belongs to, `null` for a sign-in, whose token then names nobody.
 *
 * The provider is asked first, so a provider that cannot be reached leaves no
 * token behind.
 */
export async function beginFlow(
	context: Context,
	type: ResolvedType,
	flow: {
		readonly provider: string;
		readonly returnTo: string | null;
		readonly userId: Id | null;
		readonly stepUp: SocialStepUpRequest | null;
		readonly where: string;
	},
): Promise<SocialFlowStart> {
	const { provider, returnTo, userId, stepUp, where } = flow;
	const configured = type.social?.providers.get(provider);
	if (configured === undefined) throw unknownProvider(provider, where);

	if (stepUp !== null && configured.supportsStepUp !== true) {
		throw new TypeError(
			`${where}: the provider "${provider}" does not support stepUp — it does not set supportsStepUp, so it may ignore acr_values and max_age; start the flow without stepUp, or use a provider that supports it`,
		);
	}

	const secret = mintSecret();
	const meta: FlowMeta = {
		type: type.name,
		provider,
		returnTo,
		link: userId !== null,
		stepUp,
	};
	const owner = userId ?? mintId(context.clock.now().getTime());
	const url = await callProvider(
		() => configured.authorizationUrl({ ...deriveFlow(secret), stepUp }),
		provider,
		where,
	);

	const { expiresAt } = await issueOneTime(context, {
		kind: 'socialFlow',
		userId: owner,
		address: '',
		ttlMs: context.config.tokenTtlMs.socialFlow,
		secret,
		boundHash: bindingOf(secret, meta, owner),
	});
	const value = packFlow(secret, meta);
	return {
		url: String(url),
		flow: value,
		expiresAt,
		setCookie: socialCookie(context).serialize(value, expiresAt),
	};
}

/** `SOCIAL_PROVIDER_UNKNOWN`: the provider is none the type configures. */
export function unknownProvider(
	provider: unknown,
	where: string,
	after?: { readonly returnTo: string | null; readonly flowSpent: true },
): SocialError {
	return new SocialError(
		'SOCIAL_PROVIDER_UNKNOWN',
		`${where}: the user type configures no such social provider`,
		{
			...(typeof provider === 'string' &&
			/^[a-z][a-z0-9-]{0,31}$/.test(provider)
				? { provider }
				: {}),
			...after,
		},
	);
}
