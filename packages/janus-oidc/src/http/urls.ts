/** Where the OpenID Connect endpoints live, derived from the issuer like the OAuth ones. */

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

function trimmed(pathname: string): string {
	return pathname === '/' ? '' : pathname.replace(/\/+$/, '');
}

/** `/.well-known/openid-configuration` with the issuer's path appended (Discovery §4.1). */
export function discoveryPath(issuer: string): string {
	return `/.well-known/openid-configuration${trimmed(new URL(issuer).pathname)}`;
}

export function discoveryUrl(issuer: string): string {
	return `${new URL(issuer).origin}${discoveryPath(issuer)}`;
}

/** Userinfo: a path from the origin, an absolute URL, or `<issuer>/userinfo`. */
export function userinfoUrl(issuer: string, configured?: string): URL {
	const base = new URL(issuer);
	if (configured === undefined) {
		return new URL(`${base.origin}${trimmed(base.pathname)}/userinfo`);
	}
	if (configured.startsWith('/')) {
		if (configured.includes('#') || configured.startsWith('//')) {
			throw new TypeError('createOidcProvider: paths.userinfo is not a path');
		}
		return new URL(configured, base.origin);
	}
	let url: URL;
	try {
		url = new URL(configured);
	} catch {
		throw new TypeError(
			'createOidcProvider: paths.userinfo is not a path or an absolute URL',
		);
	}
	if (
		(url.protocol !== 'https:' &&
			!(url.protocol === 'http:' && LOOPBACK.includes(url.hostname))) ||
		configured.includes('#')
	) {
		throw new TypeError(
			'createOidcProvider: paths.userinfo must be an https: URL without a fragment (http: only for localhost)',
		);
	}
	return url;
}
