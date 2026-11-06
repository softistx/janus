/**
 * The device cookie: the long-lived cookie that holds the device token
 * `@softistx/janus` answers as `deviceToken`, read from the request a
 * sign-in mutation received and set back on the response it will send.
 * The same names, defaults and option shape as `@softistx/janus-hono`.
 */

import { cookieOf, sendCookie } from './renewal';

/** The device cookie's name when none is given. */
export const DEVICE_COOKIE = 'janus-device';

/** Four hundred days: the longest a browser keeps a cookie. */
const MAX_AGE = 400 * 24 * 60 * 60;

/**
 * The long-lived cookie that holds the device token `@softistx/janus` answers
 * as `deviceToken`. Every default is the strict one, as for the session
 * cookie; give `deviceOf` and `sendDevice` the same options.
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
	/** In seconds. Four hundred days when absent — the longest a browser keeps one. */
	readonly maxAge?: number;
}

/**
 * The device token the request's cookie holds, or `null` when it holds none:
 * what a sign-in takes as `device`.
 *
 * ```ts
 * const signedIn = await auth.signIn(args, { device: deviceOf(ctx.request) });
 * ```
 */
export function deviceOf(
	request: Request,
	options: DeviceCookieOptions = {},
): string | null {
	const value = cookieOf(request, options.name ?? DEVICE_COOKIE);
	if (value === null || value === '') return null;
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

/**
 * Sets the device cookie, or sets it again so it lasts another `maxAge`:
 * queues its `Set-Cookie` for `useJanus()` to append to Yoga's response,
 * beside any other cookie the response sets.
 *
 * ```ts
 * if (result.deviceToken !== null) sendDevice(ctx.request, result.deviceToken);
 * ```
 */
export function sendDevice(
	request: Request,
	deviceToken: string,
	options: DeviceCookieOptions = {},
): void {
	const parts = [
		`${options.name ?? DEVICE_COOKIE}=${encodeURIComponent(deviceToken)}`,
		`Max-Age=${Math.floor(options.maxAge ?? MAX_AGE)}`,
		...(options.domain === undefined ? [] : [`Domain=${options.domain}`]),
		`Path=${options.path ?? '/'}`,
		'HttpOnly',
		...(options.secure === false ? [] : ['Secure']),
		`SameSite=${options.sameSite ?? 'Lax'}`,
	];
	sendCookie(request, parts.join('; '));
}
