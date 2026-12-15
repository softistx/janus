import type { Context } from '../context';
import type { SignInOptions } from '../types';
import { knownDeviceToken, mintDeviceToken } from './token';

/**
 * What a sign-in was told of the device. `token`: `undefined` when nothing —
 * devices are not tracked for that call — `null` for a device holding no
 * token yet, or the token it presented. `label`: the `deviceLabel` the
 * session records for a list of sessions, when given.
 */
export interface DeviceHint {
	readonly token: string | null | undefined;
	readonly label?: string | undefined;
}

/** The longest `deviceLabel` kept; a longer one is cut. */
export const DEVICE_LABEL_MAX = 256;

/**
 * The `deviceLabel` a sign-in's options name, cut to {@link DEVICE_LABEL_MAX},
 * or `undefined` for none or an empty one. A label of another type is a
 * wiring mistake — a bare `TypeError`.
 */
export function deviceLabel(
	options: SignInOptions | undefined,
	where: string,
): string | undefined {
	const label = options?.deviceLabel;
	if (label === undefined) return undefined;
	if (typeof label !== 'string') {
		throw new TypeError(`${where}: options.deviceLabel must be a string`);
	}
	// Control, format (bidi, zero-width) and line-separator characters are
	// dropped, then lone surrogates, and the cut is by code point: a label is
	// shown in a session list.
	const clean = label.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, '');
	if (clean === '') return undefined;
	return Array.from(clean).slice(0, DEVICE_LABEL_MAX).join('');
}

/** What a session-opening answer says of the device. */
export interface DeviceOutcome {
	readonly newDevice: boolean;
	readonly deviceToken: string | null;
}

/** No device given: nothing tracked, nothing minted. */
export const UNTRACKED: DeviceOutcome = Object.freeze({
	newDevice: false,
	deviceToken: null,
});

/**
 * The device a sign-in's options name. A JavaScript caller's options that
 * are not an object (the token itself), a `device` of another type, and a
 * device given to a `janus()` wired without `devices`, are wiring
 * mistakes — bare `TypeError`s. The value itself, whatever it holds, is the
 * client's, and never refused.
 */
export function deviceHint(
	context: Context,
	options: SignInOptions | undefined,
	where: string,
): DeviceHint {
	if (
		options !== undefined &&
		(typeof options !== 'object' || options === null)
	) {
		throw new TypeError(
			`${where}: options must be { device }, or left out — the token goes under device`,
		);
	}
	const label = deviceLabel(options, where);
	const device = options?.device;
	if (device === undefined) return { token: undefined, label };
	if (device !== null && typeof device !== 'string') {
		throw new TypeError(
			`${where}: options.device must be the device token the client holds, or null when it holds none`,
		);
	}
	if (context.config.devices === null) {
		throw new TypeError(
			`${where}: a device was given, but janus() has no devices — pass devices: { keys }`,
		);
	}
	return { token: device, label };
}

/**
 * Whether a session opening for `userId` comes from a new device, and the
 * token the client keeps from now on. A sign-up mints a token and is never
 * new: the account has no device to be new against.
 */
export function deviceOutcome(
	context: Context,
	userId: string,
	hint: DeviceHint,
	signUp: boolean,
): DeviceOutcome {
	const sealer = context.config.devices?.sealer;
	const { token } = hint;
	if (token === undefined || sealer === undefined) return UNTRACKED;

	const known =
		token === null || signUp ? null : knownDeviceToken(sealer, userId, token);
	if (known !== null) return { newDevice: false, deviceToken: known };
	return {
		newDevice: !signUp,
		deviceToken: mintDeviceToken(sealer, userId),
	};
}
