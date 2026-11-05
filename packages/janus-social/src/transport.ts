/** How requests leave: the `fetch` in use, and the client authentication. */

import * as oauth from 'oauth4webapi';
import type { SocialFetch } from './options';

/** Milliseconds a request to the identity provider may take when `timeout` is absent. */
export const DEFAULT_TIMEOUT = 10_000;

/** The request options that route oauth4webapi through `fetch`, when it is not the global one. */
export function transport(
	fetchWith: SocialFetch | undefined,
	timeout: number | undefined,
): {
	signal: () => AbortSignal;
	[oauth.customFetch]?: (url: string, options: object) => Promise<Response>;
} {
	const signal = () => AbortSignal.timeout(timeout ?? DEFAULT_TIMEOUT);
	if (fetchWith === undefined) return { signal };
	return {
		signal,
		[oauth.customFetch]: (url, options) =>
			fetchWith(url, options as RequestInit),
	};
}

/**
 * The `fetch` the provider hands to code of the application's (the identity
 * callback). Each call gets its own timeout, unless the caller passes a `signal`.
 */
export function fetcher(
	fetchWith: SocialFetch | undefined,
	timeout: number | undefined,
): SocialFetch {
	const base: SocialFetch = fetchWith ?? ((input, init) => fetch(input, init));
	return (input, init) =>
		base(input, {
			...init,
			signal: init?.signal ?? AbortSignal.timeout(timeout ?? DEFAULT_TIMEOUT),
		});
}

/** The client authentication for a secret, by the method the provider takes. */
export function clientAuth(
	secret: string,
	method: 'post' | 'basic',
): oauth.ClientAuth {
	return method === 'basic'
		? oauth.ClientSecretBasic(secret)
		: oauth.ClientSecretPost(secret);
}
