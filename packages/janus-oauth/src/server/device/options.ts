/** The device grant's options, checked once at wiring time. */

import { parseDuration } from '@softistx/janus';
import { OAuthError } from '../errors';
import type { OAuthLifetimes, OAuthServerOptions } from '../options';
import { absoluteUrl } from '../url';

/** What the device flows read from the server context. */
export interface DeviceContext {
	readonly verificationUri: string;
	/** How long a device code and its user code live, in milliseconds. */
	readonly ttlMs: number;
	/** The polling interval a new authorization starts with, in milliseconds. */
	readonly intervalMs: number;
}

/** The device settings, `null` when `deviceAuthorization` is unset; a `TypeError` for a bad one. */
export function resolveDevice(
	options: OAuthServerOptions,
	lifetimes: OAuthLifetimes,
): DeviceContext | null {
	const device = options.deviceAuthorization;
	if (device === undefined) return null;
	absoluteUrl(
		device.verificationUri,
		'createOAuthServer: deviceAuthorization.verificationUri',
	);
	if (options.store.insertDeviceAuthorization === undefined) {
		throw new TypeError(
			'createOAuthServer: deviceAuthorization needs a store with the OAuthDeviceAuthorizations capability (insertDeviceAuthorization, findDeviceAuthorization, decideDeviceAuthorization, pollDeviceAuthorization)',
		);
	}
	return {
		verificationUri: device.verificationUri,
		ttlMs: parseDuration(lifetimes.deviceCode ?? '10m', 'lifetimes.deviceCode'),
		intervalMs: parseDuration(
			lifetimes.devicePollInterval ?? '5s',
			'lifetimes.devicePollInterval',
		),
	};
}

/** The device settings, or `unsupported_grant_type` when the grant is off. */
export function deviceOf(device: DeviceContext | null): DeviceContext {
	if (device === null) {
		throw new OAuthError(
			'unsupported_grant_type',
			'the device authorization grant is not enabled on this server',
		);
	}
	return device;
}
