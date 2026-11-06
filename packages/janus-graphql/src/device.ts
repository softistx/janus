/**
 * The device cookie: the long-lived cookie that holds the device token
 * `@softistx/janus` answers as `deviceToken`, read from the request a
 * sign-in mutation received and set back on the response it will send.
 * The same names, defaults and option shape as `@softistx/janus-hono`.
 */

import {
	DEVICE_COOKIE,
	type DeviceCookieOptions,
	deviceCookie,
	deviceFromCookieHeader,
} from '@softistx/janus';
import { sendCookie } from './renewal';

// The cookie's name, options and wire format belong to `@softistx/janus`.
export { DEVICE_COOKIE, type DeviceCookieOptions };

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
	return deviceFromCookieHeader(
		checked(request, 'deviceOf').headers.get('cookie'),
		options,
	);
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
	sendCookie(
		checked(request, 'sendDevice'),
		deviceCookie(deviceToken, options),
	);
}
