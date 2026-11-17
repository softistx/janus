/** The `authorization_details` parameter of a token request (RFC 9396 §6.1): a subset of what the grant already holds, never more. */

import { fail } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { isDetailSubset } from './canonical';
import { supportedDetailTypes } from './options';
import { MAX_DETAILS_BYTES, parseAuthorizationDetails } from './parse';
import type { OAuthAuthorizationDetail } from './types';

/**
 * The details a token request asks for, parsed (not yet compared with what
 * the grant holds), or `undefined` when it carries none. Cheap and free of
 * the store, so it runs before a code is consumed: a malformed parameter
 * burns nothing. `invalid_request` on a server where no resource declares a
 * type; `invalid_authorization_details` for malformed JSON or limits. A
 * message reports a shape, never a value.
 */
export function askedAuthorizationDetails(
	ctx: ServerContext,
	params: OAuthParams,
): OAuthAuthorizationDetail[] | undefined {
	const refuse = fail('invalid_authorization_details');
	const raw = param(params, 'authorization_details', refuse);
	if (raw === undefined) return undefined;
	if (supportedDetailTypes(ctx.resources.values()).length === 0) {
		throw fail('invalid_request')(
			'authorization_details is not supported by this server',
		);
	}
	return parseAuthorizationDetails(raw, MAX_DETAILS_BYTES, refuse);
}

/**
 * The details of the new access token: those of `standing` that `asked` names
 * when it is a subset of them (compared canonically, so a re-encoded detail is
 * no subset), else all of `standing`. Asking for one the grant does not hold is
 * `invalid_authorization_details`, and the token never widens.
 */
export function narrowedAuthorizationDetails(
	asked: readonly OAuthAuthorizationDetail[] | undefined,
	standing: readonly OAuthAuthorizationDetail[],
	what: string,
): readonly OAuthAuthorizationDetail[] {
	if (asked === undefined) return standing;
	if (!isDetailSubset(asked, standing)) {
		throw fail('invalid_authorization_details')(
			`authorization_details must be a subset of what the ${what} carries`,
		);
	}
	return standing.filter((detail) => isDetailSubset([detail], asked));
}
