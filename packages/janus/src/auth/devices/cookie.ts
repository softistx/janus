/**
 * The device cookie: the long-lived cookie that holds the device token
 * `deviceToken` answers, as the `Set-Cookie` value that sets it and the
 * reading of a `Cookie` header that finds it. The integrations
 * (`@softistx/janus-hono`, `@softistx/janus-graphql`) call these, so they
 * cannot disagree on the cookie they write.
 */

/** The device cookie's name when none is given. */
export const DEVICE_COOKIE = 'janus-device';

/** Four hundred days: the longest a browser keeps a cookie. */
const MAX_AGE = 400 * 24 * 60 * 60;

/**
 * The long-lived cookie that holds the device token `@softistx/janus` answers
 * as `deviceToken`. Every default is the strict one, as for the session
 * cookie; give `deviceFromCookieHeader` and `deviceCookie` the same options.
 */
export interface DeviceCookieOptions {
	/** `'janus-device'` when absent. */
	readonly name?: string;
	readonly domain?: string;
	/** `'/'` when absent. */
	readonly path?: string;
	/** `'Lax'` when absent. */
	readonly sameSite?: 'Lax' | 'Strict' | 'None';
	/** `true` when absent. */
	readonly secure?: boolean;
	/**
	 * In seconds, rounded down. Four hundred days when absent — the longest a
	 * browser keeps one. `deviceCookie` throws a `RangeError` for a value that
	 * is not finite, is negative, or is above 34560000.
	 */
	readonly maxAge?: number;
}

/** The cookie names RFC 6265 allows, as Hono's `setCookie` checks them. */
const NAME = /^[\w!#$%&'*.^`|~+-]+$/;

/** The raw value of the cookie `name` in a `Cookie` header, or `null`. */
function rawValue(header: string, name: string): string | null {
	for (const pair of header.split(';')) {
		const at = pair.indexOf('=');
		if (at !== -1 && pair.slice(0, at).trim() === name) {
			return pair.slice(at + 1).trim();
		}
	}
	return null;
}

/**
 * The device token a request's `Cookie` header holds, or `null` when it holds
 * none or an empty one: what a sign-in takes as `device`. One pair of
 * surrounding double quotes is dropped and percent escapes are decoded; a
 * malformed escape answers the value as it came.
 *
 * ```ts
 * const device = deviceFromCookieHeader(request.headers.get('cookie'));
 * ```
 */
export function deviceFromCookieHeader(
	header: string | null | undefined,
	options: DeviceCookieOptions = {},
): string | null {
	if (header === null || header === undefined) return null;
	const raw = rawValue(header, options.name ?? DEVICE_COOKIE);
	if (raw === null) return null;
	const value =
		raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')
			? raw.slice(1, -1)
			: raw;
	if (value === '') return null;
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

/**
 * The `Set-Cookie` value that sets the device cookie, or sets it again so it
 * lasts another `maxAge`. Append it to the response, beside any other cookie.
 * Throws what Hono's `setCookie` refuses: a `TypeError` for an invalid name, a
 * `__Secure-` or `__Host-` name without its terms, or a `;`, CR or LF in
 * `domain`, `path` or `sameSite`; a `RangeError` for a `maxAge` a browser
 * would not keep.
 *
 * ```ts
 * headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken));
 * ```
 */
export function deviceCookie(
	deviceToken: string,
	options: DeviceCookieOptions = {},
): string {
	const name = options.name ?? DEVICE_COOKIE;
	const secure = options.secure ?? true;
	const path = options.path ?? '/';
	const maxAge = options.maxAge ?? MAX_AGE;
	if (!NAME.test(name)) {
		throw new TypeError(
			`deviceCookie(): name '${name}' is not a valid cookie name`,
		);
	}
	if (name.startsWith('__Secure-') && !secure) {
		throw new TypeError(
			'deviceCookie(): a __Secure- cookie must have secure: true',
		);
	}
	if (name.startsWith('__Host-')) {
		if (!secure) {
			throw new TypeError(
				'deviceCookie(): a __Host- cookie must have secure: true',
			);
		}
		if (path !== '/') {
			throw new TypeError(
				"deviceCookie(): a __Host- cookie must have path: '/'",
			);
		}
		if (options.domain) {
			throw new TypeError(
				'deviceCookie(): a __Host- cookie must have no domain',
			);
		}
	}
	for (const [key, value] of [
		['domain', options.domain],
		['path', options.path],
		['sameSite', options.sameSite],
	] as const) {
		if (value && /[;\r\n]/.test(value)) {
			throw new TypeError(
				`deviceCookie(): ${key} must not contain ';', '\\r' or '\\n'`,
			);
		}
	}
	if (!Number.isFinite(maxAge) || maxAge < 0 || maxAge > MAX_AGE) {
		throw new RangeError(
			`deviceCookie(): maxAge must be a number of seconds from 0 to ${MAX_AGE} (400 days), got ${maxAge}`,
		);
	}
	return [
		`${name}=${encodeURIComponent(deviceToken)}`,
		`Max-Age=${Math.floor(maxAge)}`,
		...(options.domain ? [`Domain=${options.domain}`] : []),
		...(path ? [`Path=${path}`] : []),
		'HttpOnly',
		...(secure ? ['Secure'] : []),
		`SameSite=${options.sameSite ?? 'Lax'}`,
	].join('; ');
}
