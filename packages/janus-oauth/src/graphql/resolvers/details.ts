import {
	MAX_DETAILS_BYTES,
	parseAuthorizationDetails,
} from '../../server/authorization-details/parse';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import { OAuthError } from '../../server/errors';
import { badInput } from '../errors';

/**
 * The `authorizationDetails` field of a view: the details as one JSON array
 * string, or `null` when the request has none. The package defines no JSON
 * scalar, so it cannot collide with the one the application's schema declares.
 */
export function detailsJson(
	details: readonly OAuthAuthorizationDetail[] | undefined,
): string | null {
	return details === undefined || details.length === 0
		? null
		: JSON.stringify(details);
}

const empty = /^\s*\[\s*\]\s*$/;

/**
 * The selection an `authorizationDetails` argument carries: `undefined` for
 * none (allow all of them), `[]` for `"[]"` (allow no detail), else the
 * details the viewer allows, read with the limits every other input has
 * (size, depth, count, repeated keys, safe numbers). `BAD_USER_INPUT` for a
 * string that breaks one, its message naming the shape and never a value.
 * Whether each one was asked for is the server's rule, not this one's.
 */
export function selectedDetails(
	json: string | null | undefined,
): readonly OAuthAuthorizationDetail[] | undefined {
	if (json === undefined || json === null) return undefined;
	if (json.length <= MAX_DETAILS_BYTES && empty.test(json)) return [];
	try {
		return parseAuthorizationDetails(
			json,
			MAX_DETAILS_BYTES,
			(description) =>
				new OAuthError('invalid_authorization_details', description),
		);
	} catch (error) {
		if (error instanceof OAuthError) {
			throw badInput(
				error.message.replace(/^authorization_details/, 'authorizationDetails'),
			);
		}
		throw error;
	}
}
