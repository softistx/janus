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
		let rule: URL;
		try {
			rule = new URL(entry);
		} catch {
			return false; // a malformed stored entry matches nothing
		}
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

/** The loopback IP literals whose port a client picks at run time (RFC 8252 §7.3). */
const LOOPBACK_IPS = new Set(['127.0.0.1', '[::1]']);

/**
 * Whether the `redirect_uri` of an `/authorize` request matches one the client
 * registered. Exact, except for loopback (RFC 8252 §7.3: "MUST allow any port
 * to be specified at the time of the request for loopback IP redirect URIs"):
 *
 * - an `http:` entry on `127.0.0.1` or `[::1]` matches the same host, path and
 *   query on any port, whether or not the entry names one;
 * - `localhost` is **not** any-port, unless its entry is written without a
 *   port (see `redirectUriAllowed`): RFC 8252 §8.3 advises the IP literals,
 *   since a name can resolve to something that is not the local machine.
 *
 * The IPv4 and IPv6 literals never match each other.
 */
export function redirectUriMatches(
	candidate: string,
	registered: readonly string[],
): boolean {
	let url: URL;
	try {
		url = new URL(candidate);
	} catch {
		return false;
	}
	// A request never carries a fragment or credentials (RFC 6749 §3.1.2), whatever the entry.
	if (candidate.includes('#') || url.username !== '' || url.password !== '') {
		return false;
	}
	if (redirectUriAllowed(candidate, registered)) return true;
	if (url.protocol !== 'http:' || !LOOPBACK_IPS.has(url.hostname)) return false;
	return registered.some((entry) => {
		let rule: URL;
		try {
			rule = new URL(entry);
		} catch {
			return false;
		}
		return (
			rule.protocol === 'http:' &&
			rule.hostname === url.hostname &&
			rule.pathname === url.pathname &&
			rule.search === url.search
		);
	});
}
