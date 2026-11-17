/** What a consent allows: a subset of what the request asked, scope by scope and detail by detail. */

import {
	canonicalDetail,
	uniqueDetails,
} from './authorization-details/canonical';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { OAuthError } from './errors';

/** The scopes `allowed` names (default: all of `asked`), deduplicated and sorted; `invalid_scope` for one that was not asked for. */
function subsetOfScopes(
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
	return scopes;
}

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
	const scopes = subsetOfScopes(asked, allowed);
	if (scopes.length === 0) throw emptyConsent();
	return scopes;
}

/**
 * The details `allowed` names (default: all of `asked`), as the request's own
 * validated elements in its order. Elements are compared canonically, so a
 * reordered copy is the detail asked for and a changed one is not:
 * `invalid_authorization_details` for a detail that was not asked for (a user
 * may allow fewer details, never more or other ones).
 */
function subsetOfDetails(
	asked: readonly OAuthAuthorizationDetail[],
	allowed: readonly OAuthAuthorizationDetail[] | undefined,
): OAuthAuthorizationDetail[] {
	if (allowed === undefined) return structuredClone([...asked]);
	if (!Array.isArray(allowed)) {
		throw new TypeError('approve: authorizationDetails must be an array');
	}
	const wanted = new Set(uniqueDetails(allowed).map(canonicalDetail));
	const known = new Set(asked.map(canonicalDetail));
	if ([...wanted].some((form) => !known.has(form))) {
		throw new OAuthError(
			'invalid_authorization_details',
			'a detail was not asked for: a user may allow fewer details, never more or other ones',
		);
	}
	return structuredClone(asked.filter((d) => wanted.has(canonicalDetail(d))));
}

/** What a consent decides: the scopes and the authorization details it allows. */
export interface ConsentDecision {
	readonly scopes: string[];
	readonly authorizationDetails: OAuthAuthorizationDetail[];
}

/**
 * The scopes and details a consent allows (each a subset of what was asked,
 * everything by default). A consent needs at least one of either: a request
 * for details alone (no scope) is live through them. `invalid_scope` or
 * `invalid_authorization_details` for more than was asked, and for nothing at
 * all (to refuse, `deny`).
 */
export function consentDecision(
	asked: {
		readonly scopes: readonly string[];
		readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	},
	allowed: {
		readonly scopes?: readonly string[];
		readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	},
): ConsentDecision {
	const scopes = subsetOfScopes(asked.scopes, allowed.scopes);
	const authorizationDetails = subsetOfDetails(
		asked.authorizationDetails ?? [],
		allowed.authorizationDetails,
	);
	if (scopes.length === 0 && authorizationDetails.length === 0) {
		throw emptyConsent((asked.authorizationDetails ?? []).length > 0);
	}
	return { scopes, authorizationDetails };
}

/** The refusal of a consent that allows nothing; `withDetails` when the request asked for authorization details too. */
export function emptyConsent(withDetails = false): OAuthError {
	return new OAuthError(
		'invalid_scope',
		withDetails
			? 'allow at least one scope or authorization detail, or deny the request'
			: 'allow at least one scope, or deny the request',
	);
}
