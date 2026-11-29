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

/** An endpoint: a path from the origin, an absolute URL, or `<issuer>/<name>`; `option` names it in a refusal. */
function endpointUrl(
	issuer: string,
	configured: string | undefined,
	name: string,
	option: string,
): URL {
	const base = new URL(issuer);
	if (configured === undefined) {
		return new URL(`${base.origin}${trimmed(base.pathname)}/${name}`);
	}
	if (configured.startsWith('/')) {
		if (configured.includes('#') || configured.startsWith('//')) {
			throw new TypeError(`createOidcProvider: ${option} is not a path`);
		}
		return new URL(configured, base.origin);
	}
	let url: URL;
	try {
		url = new URL(configured);
	} catch {
		throw new TypeError(
			`createOidcProvider: ${option} is not a path or an absolute URL`,
		);
	}
	if (
		(url.protocol !== 'https:' &&
			!(url.protocol === 'http:' && LOOPBACK.includes(url.hostname))) ||
		configured.includes('#')
	) {
		throw new TypeError(
			`createOidcProvider: ${option} must be an https: URL without a fragment (http: only for localhost)`,
		);
	}
	return url;
}

/** Userinfo: a path from the origin, an absolute URL, or `<issuer>/userinfo`. */
export const userinfoUrl = (issuer: string, configured?: string): URL =>
	endpointUrl(issuer, configured, 'userinfo', 'paths.userinfo');

/** End session: a path from the origin, an absolute URL, or `<issuer>/end-session`. */
export const endSessionUrl = (issuer: string, configured?: string): URL =>
	endpointUrl(issuer, configured, 'end-session', 'paths.endSession');

/** Where a logout with no `post_logout_redirect_uri` lands, as an absolute URL: `endSession.defaultRedirect` against the issuer. */
export const defaultRedirectUrl = (
	issuer: string,
	configured: string,
): string =>
	endpointUrl(issuer, configured, '', 'endSession.defaultRedirect').href;
