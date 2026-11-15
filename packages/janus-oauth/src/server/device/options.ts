/** The device grant's options, checked once at wiring time. */

import { parseDuration } from '@softistx/janus';
import { OAuthError } from '../errors';
import type { OAuthLifetimes, OAuthServerOptions } from '../options';
import { absoluteUrl } from '../url';

/** `createOAuthServer({ deviceAuthorization })`: turns on the device grant. */
export interface OAuthDeviceOptions {
	/** Where the user types the code: an absolute URL, the page you build. */
	readonly verificationUri: string;
	/**
	 * Whether dynamic client registration (RFC 7591) may register a client
	 * for the device grant. Default `false`: `registerClient()` refuses the
	 * `urn:ietf:params:oauth:grant-type:device_code` grant type with
	 * `invalid_client_metadata`, because a device client is a public client
	 * anyone could register under any name and show on your verification page.
	 * Clients created with `createClient()` or `store.upsertClient()` are
	 * never affected.
	 */
	readonly dynamicClients?: boolean;
}

/** What the device flows read from the server context. */
export interface DeviceContext {
	readonly verificationUri: string;
	/** Whether dynamic registration may register a device client. */
	readonly dynamicClients: boolean;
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
		dynamicClients: device.dynamicClients === true,
		ttlMs: parseDuration(lifetimes.deviceCode ?? '10m', 'lifetimes.deviceCode'),
		intervalMs: parseDuration(
			lifetimes.devicePollInterval ?? '5s',
			'lifetimes.devicePollInterval',
		),
	};
}

/** The device settings, or `unsupported_grant_type` when the grant is off. */
export function requireDevice(device: DeviceContext | null): DeviceContext {
	if (device === null) {
		throw new OAuthError(
			'unsupported_grant_type',
			'the device authorization grant is not enabled on this server',
		);
	}
	return device;
}
