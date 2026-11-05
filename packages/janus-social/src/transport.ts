/** How requests leave: the `fetch` in use, and the client authentication. */

import * as oauth from 'oauth4webapi';
import type { SocialFetch } from './options';

/** The request options that route oauth4webapi through `fetch`, when it is not the global one. */
export function transport(fetchWith: SocialFetch | undefined): {
	[oauth.customFetch]?: (url: string, options: object) => Promise<Response>;
} {
	if (fetchWith === undefined) return {};
	return {
		[oauth.customFetch]: (url, options) =>
			fetchWith(url, options as RequestInit),
	};
}

/** The `fetch` the provider hands to code of the application's (the identity callback). */
export function fetcher(fetchWith: SocialFetch | undefined): SocialFetch {
	return fetchWith ?? ((input, init) => fetch(input, init));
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
