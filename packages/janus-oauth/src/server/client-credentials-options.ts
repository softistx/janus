/** The `clientCredentials` option of `createOAuthServer`: a boolean, and a resource to serve it. */

import type { OAuthResource } from './option-types';

/** Whether the `client_credentials` grant is on; a `TypeError` for a non-boolean, or for `true` with no resource that opted in. */
export function resolveClientCredentials(
	options: { readonly clientCredentials?: unknown },
	resources: ReadonlyMap<string, OAuthResource>,
): boolean {
	const { clientCredentials } = options;
	if (clientCredentials === undefined) return false;
	if (typeof clientCredentials !== 'boolean') {
		throw new TypeError(
			'createOAuthServer: clientCredentials must be a boolean',
		);
	}
	if (
		clientCredentials &&
		![...resources.values()].some((r) => r.clientCredentials === true)
	) {
		throw new TypeError(
			'createOAuthServer: clientCredentials needs a resource that opts in (resources[url].clientCredentials: true): the grant is invalid_target for the others',
		);
	}
	return clientCredentials;
}
