/**
 * Redirect URI rules, for dynamic registration and metadata documents: an
 * `https:` URL, or `http:` on a loopback host (native clients, RFC 8252
 * §7.3). No fragment, no credentials, no wildcard. Matching stays exact.
 */

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const MAX_LENGTH = 2048;

/** A loopback entry written without a port (an explicit `:80` is a port). */
const PORTLESS = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?:[/?]|$)/i;

/** Why `redirectUri` is not allowed, or `null` when it is. */
export function redirectUriProblem(redirectUri: string): string | null {
	if (redirectUri.length > MAX_LENGTH) return 'is too long';
	let url: URL;
	try {
		url = new URL(redirectUri);
	} catch {
		return 'is not an absolute URL';
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		return 'must be an https: URL, or http: on localhost';
	}
	if (url.protocol === 'http:' && !LOOPBACK_HOSTS.has(url.hostname)) {
		return 'must be an https: URL, or http: on localhost';
	}
	if (redirectUri.includes('#')) return 'must not carry a fragment';
	if (url.username !== '' || url.password !== '') {
		return 'must not carry credentials';
	}
	if (url.hostname.includes('*') || redirectUri.includes('*')) {
		return 'must not contain a wildcard';
	}
	return null;
}

function isLoopback(url: URL): boolean {
	return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
}

/**
 * Whether `candidate` is covered by an `allowed` entry: equal to it, or, for
 * an `http:` loopback entry written without a port, the same URL on any port
 * (a native client picks its port at run time).
 */
export function redirectUriAllowed(
	candidate: string,
	allowed: readonly string[],
): boolean {
	if (allowed.includes(candidate)) return true;
	let url: URL;
	try {
		url = new URL(candidate);
	} catch {
		return false;
	}
	return allowed.some((entry) => {
		const rule = new URL(entry);
		return (
			isLoopback(rule) &&
			PORTLESS.test(entry) &&
			isLoopback(url) &&
			rule.hostname === url.hostname &&
			rule.pathname === url.pathname &&
			rule.search === url.search
		);
	});
}
