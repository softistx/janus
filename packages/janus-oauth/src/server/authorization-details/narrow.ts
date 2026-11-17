/** The `authorization_details` parameter of a token request (RFC 9396 §6.1): a subset of what the grant already holds, never more. */

import type { OAuthClientRecord } from '../../store/types';
import { fail } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { isDetailSubset } from './canonical';
import { supportedDetailTypes } from './options';
import { MAX_DETAILS_BYTES, parseAuthorizationDetails } from './parse';
import type { OAuthAuthorizationDetail } from './types';
import { validateAuthorizationDetails } from './validate';

/**
 * The details a token request asks for, normalised the way `/authorize` does
 * (the type declared by `resource`, listed by the client, `locations` equal to
 * the resource, the type's schema output), or `undefined` when it carries
 * none. Free of the grant, so it runs before a code is consumed: a malformed,
 * undeclared or schema-invalid parameter burns nothing. `invalid_request` on a
 * server where no resource declares a type; `invalid_authorization_details`
 * for the rest. A message reports a shape, never a value.
 */
export async function askedAuthorizationDetails(
	ctx: ServerContext,
	params: OAuthParams,
	target: {
		readonly client: OAuthClientRecord | null;
		readonly resourceUrl: string;
	},
): Promise<OAuthAuthorizationDetail[] | undefined> {
	const refuse = fail('invalid_authorization_details');
	const raw = param(params, 'authorization_details', refuse);
	if (raw === undefined) return undefined;
	if (supportedDetailTypes(ctx.resources.values()).length === 0) {
		throw fail('invalid_request')(
			'authorization_details is not supported by this server',
		);
	}
	const details = parseAuthorizationDetails(raw, MAX_DETAILS_BYTES, refuse);
	const resource = ctx.resources.get(target.resourceUrl);
	if (resource === undefined) {
		throw fail('invalid_target')(
			'resource is not one this server issues tokens for',
		);
	}
	return validateAuthorizationDetails({
		details,
		resourceUrl: target.resourceUrl,
		resource,
		allowedTypes: target.client?.authorizationDetailsTypes,
		refuse,
	});
}

/**
 * The details of `held` that `allowed` names, each compared in its canonical
 * form (a re-encoded detail is no held one), in `held`'s order.
 */
export function detailsWithin(
	held: readonly OAuthAuthorizationDetail[],
	allowed: readonly OAuthAuthorizationDetail[],
): OAuthAuthorizationDetail[] {
	return held.filter((detail) => isDetailSubset([detail], allowed));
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
	return detailsWithin(standing, asked);
}
