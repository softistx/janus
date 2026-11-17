/** Where a token exchange's new token goes and what it may hold: the target resource and the scope ceiling. */

import type { ResolvedAccessToken } from '../access';
import type { OAuthAuthorizationDetail } from '../authorization-details/types';
import { MAX_PARAM, resolveResource } from '../authorize-params';
import { fail } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';

/** The resource, the scopes and the details the new token may hold before the policy narrows them. */
export interface ExchangeTarget {
	readonly resource: string;
	readonly scopes: readonly string[];
	/** The subject's details on its own resource, `[]` on another one (a re-target drops them). */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
}

/**
 * The target resource (RFC 8707): `resource`, else `audience` (accepted only
 * as the URL of a configured resource, and equal to `resource` when both are
 * sent), else the subject token's own. Always one of the server's resources:
 * `invalid_target` otherwise.
 */
function targetResource(
	ctx: ServerContext,
	params: OAuthParams,
	subject: ResolvedAccessToken,
): { url: string; scopes: readonly string[] } {
	const invalid = fail('invalid_target');
	const resource = param(params, 'resource', invalid);
	const audience = param(params, 'audience', invalid);
	if (
		resource !== undefined &&
		audience !== undefined &&
		resource !== audience
	) {
		throw invalid('resource and audience name different targets');
	}
	const url = resource ?? audience ?? subject.token.resource;
	return { url, scopes: resolveResource(ctx, url, fail).resource.scopes };
}

/**
 * The scopes the request asks for: `scope`, else all the subject token holds.
 * Asking for one the subject token does not hold now is `invalid_scope`: an
 * exchange never widens.
 */
function askedScopes(
	params: OAuthParams,
	live: readonly string[],
): readonly string[] {
	const invalid = fail('invalid_scope');
	const scope = param(params, 'scope', invalid);
	if (scope === undefined) return live;
	if (scope.length > MAX_PARAM) {
		throw invalid(`scope is longer than ${MAX_PARAM} characters`);
	}
	const asked = [...new Set(scope.split(' ').filter((s) => s !== ''))];
	if (asked.length === 0 || asked.some((s) => !live.includes(s))) {
		throw invalid('scope asks for more than the subject token holds');
	}
	return asked;
}

/**
 * The target of an exchange of `subject`. The ceiling is the subject token's
 * live scopes (what its grant still allows), cut to what the request asks
 * for and to what the target resource offers. Its live details go along on
 * the same resource, and are dropped on another one. No scope and no detail
 * left is `invalid_scope`.
 */
export function resolveTarget(
	ctx: ServerContext,
	params: OAuthParams,
	subject: ResolvedAccessToken,
): ExchangeTarget {
	const target = targetResource(ctx, params, subject);
	const scopes = askedScopes(params, subject.scopes).filter((s) =>
		target.scopes.includes(s),
	);
	const authorizationDetails =
		target.url === subject.token.resource ? subject.authorizationDetails : [];
	if (scopes.length === 0 && authorizationDetails.length === 0) {
		throw fail('invalid_scope')(
			'no scope is left: the target resource offers none of what the subject token holds and the request asks for',
		);
	}
	return { resource: target.url, scopes, authorizationDetails };
}
