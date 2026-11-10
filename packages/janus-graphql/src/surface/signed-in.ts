/** The sign-in answer's side effects, shared by the passkey, second-factor and social modules. */

import type { SignedIn } from '@softistx/janus';
import { type DeviceCookieOptions, sendDevice } from '../device';
import { sendCookie, sendNoStore } from '../renewal';

/** What the answer reads on the user type's cookie surface and on the options. */
export interface SignedInSink {
	readonly auth: {
		readonly cookie: {
			serialize(token: string, session: SignedIn<unknown>['session']): string;
		};
	};
	readonly answerToken: boolean;
	/** The device cookie's attributes, or `undefined` when devices are not tracked. */
	readonly device: DeviceCookieOptions | undefined;
}

/**
 * A completed sign-in's cookies and fields: the session cookie unless the
 * token is answered (then the response is `no-store`, as it carries a
 * session token), the device cookie when the device is new to track, then
 * the fields every sign-in answer shares.
 */
export function signedInAnswer<U extends { readonly id: string }>(
	{ auth, answerToken, device }: SignedInSink,
	request: Request,
	done: SignedIn<U>,
) {
	if (answerToken) {
		sendNoStore(request);
	} else {
		sendCookie(request, auth.cookie.serialize(done.token, done.session));
	}
	if (device !== undefined && done.deviceToken !== null) {
		sendDevice(request, done.deviceToken, device);
	}
	return {
		user: done.user,
		token: answerToken ? done.token : null,
		userId: done.user.id,
		expiresAt: done.session.expiresAt.toISOString(),
		newDevice: done.newDevice,
	};
}
