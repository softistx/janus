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
 * Throws a `RangeError` for a `maxAge` a browser would not keep.
 *
 * ```ts
 * headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken));
 * ```
 */
export function deviceCookie(
	deviceToken: string,
	options: DeviceCookieOptions = {},
): string {
	const maxAge = options.maxAge ?? MAX_AGE;
	if (!Number.isFinite(maxAge) || maxAge < 0 || maxAge > MAX_AGE) {
		throw new RangeError(
			`deviceCookie(): maxAge must be a number of seconds from 0 to ${MAX_AGE} (400 days), got ${maxAge}`,
		);
	}
	return [
		`${options.name ?? DEVICE_COOKIE}=${encodeURIComponent(deviceToken)}`,
		`Max-Age=${Math.floor(maxAge)}`,
		...(options.domain === undefined ? [] : [`Domain=${options.domain}`]),
		`Path=${options.path ?? '/'}`,
		'HttpOnly',
		...(options.secure === false ? [] : ['Secure']),
		`SameSite=${options.sameSite ?? 'Lax'}`,
	].join('; ');
}
