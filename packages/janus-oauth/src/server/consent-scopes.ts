/** The scopes a consent allows: a non-empty subset of what the request asked. */

import { OAuthError } from './errors';

/**
 * `allowed` (default: all of `asked`), deduplicated and sorted. `invalid_scope`
 * for a scope that was not asked for (a user may allow fewer, never more) and
 * for none at all: an empty consent would narrow the user's standing grant to
 * nothing and revoke it, so refusing is `deny`, never `approve` with `[]`.
 */
export function consentScopes(
	asked: readonly string[],
	allowed: readonly string[] | undefined,
): string[] {
	const scopes = [...new Set(allowed ?? asked)].sort();
	if (scopes.some((scope) => !asked.includes(scope))) {
		throw new OAuthError(
			'invalid_scope',
			'a scope was not asked for: a user may allow fewer scopes, never more',
		);
	}
	if (scopes.length === 0) throw emptyConsent();
	return scopes;
}

/** The refusal of a consent that allows nothing. */
export function emptyConsent(): OAuthError {
	return new OAuthError(
		'invalid_scope',
		'allow at least one scope, or deny the request',
	);
}
