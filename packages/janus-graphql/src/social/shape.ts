/**
 * The answers of the social resolvers: a core result as the plain object the
 * schema's fields read, timestamps as ISO-8601 strings.
 */

import type { SocialFlowStart, SocialLink } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import type { FlowOut, LinkOut } from './types';

export const linkOut = (link: SocialLink): LinkOut => ({
	provider: link.provider,
	accountId: link.accountId,
	email: link.email,
	linkedAt: link.linkedAt.toISOString(),
});

export const flowOut = (start: SocialFlowStart): FlowOut => ({
	url: start.url,
	flow: start.flow,
	expiresAt: start.expiresAt.toISOString(),
});

/** The query of the provider's callback URL, absolute or relative; nothing of it is echoed back. */
export function callbackOf(callbackUrl: string): URLSearchParams {
	try {
		return new URL(callbackUrl, 'http://callback.invalid').searchParams;
	} catch {
		throw new GraphQLError('callbackUrl must be a URL', {
			extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
		});
	}
}
