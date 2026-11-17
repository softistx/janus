import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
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

/**
 * The selection an `authorizationDetails` argument carries: `undefined` for
 * none (allow all of them), else the details the viewer allows. `BAD_USER_INPUT`
 * for a string that is not a JSON array of objects. Whether each one was asked
 * for is the server's rule, not this one's.
 */
export function selectedDetails(
	json: string | null | undefined,
): readonly OAuthAuthorizationDetail[] | undefined {
	if (json === undefined || json === null) return undefined;
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		throw badInput('authorizationDetails must be a JSON array');
	}
	if (
		!Array.isArray(parsed) ||
		parsed.some(
			(item) =>
				typeof item !== 'object' || item === null || Array.isArray(item),
		)
	) {
		throw badInput('authorizationDetails must be a JSON array of objects');
	}
	return parsed as OAuthAuthorizationDetail[];
}
