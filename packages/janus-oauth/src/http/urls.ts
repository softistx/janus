/** The URLs of the endpoints and of the well-known documents, and the rule that ties them to the issuer. */

/** `https:` (or `http:` on a loopback host), absolute, no fragment. */
export function checkedUrl(value: string, where: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new TypeError(`${where}: "${value}" is not an absolute URL`);
	}
	const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
	if (
		(url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
		value.includes('#')
	) {
		throw new TypeError(
			`${where}: "${value}" must be an https: URL without a fragment (http: only for localhost)`,
		);
	}
	return url;
}

/** An issuer also carries no query (RFC 8414 §2). */
export function checkedIssuer(value: string, where: string): URL {
	const url = checkedUrl(value, where);
	if (url.search !== '' || value.includes('?')) {
		throw new TypeError(`${where}: "${value}" must not carry a query`);
	}
	return url;
}

function trimmed(pathname: string): string {
	return pathname === '/' ? '' : pathname.replace(/\/+$/, '');
}

/** `/.well-known/<suffix>` with the URL's path inserted after it (RFC 8414 §3.1, RFC 9728 §3.1). */
export function wellKnownPath(suffix: string, url: URL): string {
	return `/.well-known/${suffix}${trimmed(url.pathname)}`;
}

export function wellKnownUrl(suffix: string, url: URL): string {
	return `${url.origin}${wellKnownPath(suffix, url)}`;
}

/** An endpoint given as a path (from the origin) or an absolute URL, resolved against the issuer. */
export function endpointUrl(
	value: string | undefined,
	fallback: string,
	issuer: URL,
	where: string,
): URL {
	if (value === undefined) {
		return new URL(`${issuer.origin}${trimmed(issuer.pathname)}${fallback}`);
	}
	if (value.startsWith('/')) {
		if (value.includes('#') || value.startsWith('//')) {
			throw new TypeError(`${where}: "${value}" is not a path`);
		}
		return new URL(value, issuer.origin);
	}
	return checkedUrl(value, where);
}
