import {
	DEVICE_COOKIE,
	type DeviceCookieOptions,
	deviceCookie,
	deviceFromCookieHeader,
} from '@softistx/janus';
import type { Context } from 'hono';

// The cookie's name, options and wire format belong to `@softistx/janus`.
export { DEVICE_COOKIE, type DeviceCookieOptions };

/**
 * The device token the request's cookie holds, or `null` when it holds none:
 * what a sign-in takes as `device`.
 *
 * ```ts
 * const signedIn = await auth.signIn({ email, password }, { device: deviceOf(c) });
 * ```
 */
export function deviceOf(
	c: Context,
	options: DeviceCookieOptions = {},
): string | null {
	return deviceFromCookieHeader(c.req.header('cookie'), options);
}

/** Sets the device cookie, or sets it again so it lasts another `maxAge`. Appends. */
export function sendDevice(
	c: Context,
	deviceToken: string,
	options: DeviceCookieOptions = {},
): void {
	c.header('Set-Cookie', deviceCookie(deviceToken, options), { append: true });
}
