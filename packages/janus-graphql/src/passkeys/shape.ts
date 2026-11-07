/**
 * The answers of the passkey resolvers: a core result as the plain object the
 * schema's fields read, timestamps as ISO-8601 strings, WebAuthn JSON as text.
 */

import type { Passkey } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import type { Context, PasskeyOut } from './types';

export const passkeyOut = (passkey: Passkey): PasskeyOut => ({
	credentialId: passkey.credentialId,
	name: passkey.name,
	transports: passkey.transports,
	aaguid: passkey.aaguid,
	backupEligible: passkey.backupEligible,
	backedUp: passkey.backedUp,
	createdAt: passkey.createdAt.toISOString(),
	lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
});

/** The request: the session and device cookies are HTTP, so a context with none is a wiring mistake. */
export function requestOf(ctx: Context | undefined): Request {
	if (ctx?.request === undefined) {
		throw new TypeError(
			'passkeyResolvers(): the GraphQL context has no request — build the context from an HTTP request (Yoga does)',
		);
	}
	return ctx.request;
}

/**
 * What the browser answered, parsed from the string the client sent. A text
 * that is not JSON is `BAD_USER_INPUT`, 400, before anything is spent; none
 * of it is echoed back.
 */
export function jsonOf(text: string, argument: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		throw new GraphQLError(`${argument} must be a JSON string`, {
			extensions: { code: 'BAD_USER_INPUT', http: { status: 400 } },
		});
	}
}
