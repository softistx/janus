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
	/**
	 * In seconds. Four hundred days when absent — the longest a browser keeps
	 * one. Unlike `@softistx/janus-hono`, which throws above four hundred days
	 * and leaves `Max-Age` out for a negative value, this writes the value
	 * given, rounded down; keep it within 0 to 34560000.
	 */
	readonly maxAge?: number;
}

/** The request, or a clear refusal: over graphql-ws a context has none. */
function checked(request: Request | undefined, call: string): Request {
	if (typeof request?.headers?.get !== 'function') {
		throw new TypeError(
			`${call}(): the GraphQL context has no request — the device cookie is an HTTP matter, so call it from an operation served over HTTP (Yoga), not graphql-ws`,
		);
	}
	return request;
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
	const raw = cookieOf(
		checked(request, 'deviceOf'),
		options.name ?? DEVICE_COOKIE,
	);
	if (raw === null) return null;
	// One pair of surrounding double quotes is dropped, as Hono's getCookie does.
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
	sendCookie(checked(request, 'sendDevice'), parts.join('; '));
}
