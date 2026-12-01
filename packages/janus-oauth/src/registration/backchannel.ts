/** The back-channel logout metadata of a client (OpenID Connect Back-Channel Logout 1.0 §2.2): an `https:` URI, and a boolean. */

const MAX_LENGTH = 2048;

/** Why `uri` cannot be a `backchannel_logout_uri`, or `null` when it can: an absolute `https:` URL with no fragment and no credentials. */
export function backchannelUriProblem(uri: unknown): string | null {
	if (typeof uri !== 'string') return 'must be a string';
	if (uri.length > MAX_LENGTH) return 'is too long';
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return 'is not an absolute URL';
	}
	if (url.protocol !== 'https:') return 'must be an https: URL';
	if (uri.includes('#')) return 'must not carry a fragment';
	if (url.username !== '' || url.password !== '') {
		return 'must not carry credentials';
	}
	return null;
}

/** Whether a restricted registration policy accepts `uri`: it is on the origin of one of the redirect URIs the application listed (an `open` policy accepts any). */
export function backchannelAllowed(
	uri: string,
	policy: 'open' | { readonly redirectUris: readonly string[] },
): boolean {
	if (policy === 'open') return true;
	const { origin } = new URL(uri);
	return policy.redirectUris.some((listed) => {
		try {
			return new URL(listed).origin === origin;
		} catch {
			return false;
		}
	});
}
