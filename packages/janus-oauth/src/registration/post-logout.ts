/** The `post_logout_redirect_uris` of a client (RP-Initiated Logout 1.0 §3.1): the redirect URI rules, a list of at most ten. */

import { redirectUriProblem } from './redirect-uri';

const MAX_POST_LOGOUT_URIS = 10;

/** Why `uris` is not a usable list, or `null` when it is. */
export function postLogoutProblem(uris: readonly string[]): string | null {
	if (uris.length > MAX_POST_LOGOUT_URIS) {
		return `holds more than ${MAX_POST_LOGOUT_URIS} URIs`;
	}
	for (const uri of uris) {
		const problem = redirectUriProblem(uri);
		if (problem !== null) return `a URI ${problem}`;
	}
	return null;
}

/** The `post_logout_redirect_uris` member of a metadata document: the de-duplicated list (`undefined` when absent), or why it is refused. */
export function postLogoutOfDocument(
	value: unknown,
): { readonly uris: string[] | undefined } | { readonly problem: string } {
	if (value === undefined) return { uris: undefined };
	if (!Array.isArray(value) || !value.every((uri) => typeof uri === 'string')) {
		return { problem: 'must be a list of strings' };
	}
	const problem = postLogoutProblem(value);
	return problem === null ? { uris: [...new Set<string>(value)] } : { problem };
}
