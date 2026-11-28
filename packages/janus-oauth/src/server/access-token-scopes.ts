/** The `accessTokens.scopes` option: a narrow-only hook that sets the scopes of one access token. */

import type { OAuthSubjectType } from './client-subject';
import { OAuthError } from './errors';
import type { OAuthAccessTokens } from './signing-keys';

/** What the `accessTokens.scopes` hook is given: data only. */
export interface AccessTokenScopesContext {
	/** The user's id (the client's id for a client-only token, see `subjectType`): the `sub` claim. */
	readonly subject: string;
	/** `'client'` for a `client_credentials` token; absent means `'user'`. */
	readonly subjectType?: OAuthSubjectType;
	readonly clientId: string;
	/** The resource the token is for: the `aud` claim. */
	readonly audience: string;
	/** The most the token may carry: what the grant, the request and the refresh token allow. A copy. */
	readonly scopes: readonly string[];
}

/**
 * The scopes of one access token, a subset of `context.scopes`. A promise is
 * awaited. Runs when a code, a refresh token, a device code or a subject token
 * is exchanged, before the `claims` hook. Its result is the token's `scope`
 * (claim and record) and the answer's `scope`. A scope outside
 * `context.scopes` rejects the request with a `TypeError` (never widened), an
 * empty result with `invalid_scope`, and a hook that throws rejects it too; no
 * token is stored. A refresh token keeps the grant's scopes, so a later
 * refresh can widen again up to them.
 */
export type AccessTokenScopesHook = (
	context: AccessTokenScopesContext,
) => readonly string[] | Promise<readonly string[]>;

/** The hook that narrows access token scopes, or `null`. */
export function resolveAccessTokenScopes(
	accessTokens: OAuthAccessTokens | undefined,
): AccessTokenScopesHook | null {
	const scopes: unknown = accessTokens?.scopes;
	if (scopes === undefined) return null;
	if (typeof scopes !== 'function') {
		throw new TypeError(
			'createOAuthServer: accessTokens.scopes must be a function',
		);
	}
	return scopes as AccessTokenScopesHook;
}

/** The hook's scopes for one token, checked: a subset of `context.scopes`, not empty. Without a hook, or with nothing granted, the granted scopes. */
export async function narrowedAccessScopes(
	hook: AccessTokenScopesHook | null,
	context: AccessTokenScopesContext,
): Promise<string[]> {
	if (hook === null || context.scopes.length === 0) return [...context.scopes];
	const returned: unknown = await hook({
		...context,
		scopes: [...context.scopes],
	});
	if (!Array.isArray(returned)) {
		throw new TypeError(
			'createOAuthServer: accessTokens.scopes must return an array of scopes',
		);
	}
	// One copy: what is validated is what is returned, whatever the hook keeps.
	const list: unknown[] = [...returned];
	if (!list.every((scope): scope is string => typeof scope === 'string')) {
		throw new TypeError(
			'createOAuthServer: accessTokens.scopes must return an array of scopes',
		);
	}
	const granted = new Set(context.scopes);
	for (const scope of list as string[]) {
		if (!granted.has(scope)) {
			throw new TypeError(
				`createOAuthServer: accessTokens.scopes cannot widen the granted scopes: '${scope}' was not granted`,
			);
		}
	}
	const kept = [...new Set(list as string[])].sort();
	if (kept.length === 0) {
		throw new OAuthError('invalid_scope', 'no scope is allowed for this token');
	}
	return kept;
}
