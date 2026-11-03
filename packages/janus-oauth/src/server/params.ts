import type { OAuthError } from './errors';

/** Request parameters: a query string, a form body, or a plain record. */
export type OAuthParams =
	| URLSearchParams
	| Readonly<Record<string, string | undefined>>;

/**
 * One parameter, or `undefined` when absent or empty. A parameter that
 * appears twice is refused (RFC 6749 §3.1): "the first one wins" is how
 * smuggling works.
 */
export function param(
	params: OAuthParams,
	name: string,
	fail: (description: string) => OAuthError,
): string | undefined {
	if (params instanceof URLSearchParams) {
		const all = params.getAll(name);
		if (all.length > 1) throw fail(`${name} is repeated`);
		return all[0] === '' ? undefined : all[0];
	}
	const value = params[name];
	return value === '' ? undefined : value;
}

/** The redirect URI with `params` added to its query (RFC 6749 §4.1.2). */
export function redirectWith(
	redirectUri: string,
	params: Readonly<Record<string, string | null | undefined>>,
): string {
	const url = new URL(redirectUri);
	for (const [key, value] of Object.entries(params)) {
		if (value !== null && value !== undefined) url.searchParams.set(key, value);
	}
	return url.toString();
}
