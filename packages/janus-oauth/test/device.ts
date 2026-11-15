/**
 * The device grant specs' shared setup, beside `flow.ts`: a server with the
 * grant on, the client that opted in, and the request parameters. Specs only
 * — no case lives here.
 */

import type { Id } from '@softistx/janus';
import {
	DEVICE_GRANT,
	type OAuthClientGrantType,
	type OAuthClientRecord,
	type OAuthStore,
} from '../src/store/types';
import { ada, resource, setup } from './flow';

export const deviceUri = 'https://id.example.test/device';

/** Stores a public client that opted into the device grant (`device-1`); `overrides` change any field. */
export function upsertDeviceClient(
	store: OAuthStore,
	clock: { now(): Date },
	overrides: Partial<OAuthClientRecord> = {},
): Promise<void> {
	return store.upsertClient({
		id: 'device-1',
		name: 'Device client',
		redirectUris: [],
		source: 'registered',
		createdAt: clock.now(),
		expiresAt: null,
		grantTypes: [DEVICE_GRANT],
		...overrides,
	});
}

/** A server with the device grant on, one user and a client that opted in (`device-1`), ready. */
export async function deviceSetup(
	overrides: Parameters<typeof setup>[0] = {},
	grantTypes: readonly OAuthClientGrantType[] = [DEVICE_GRANT],
) {
	const env = setup({
		deviceAuthorization: { verificationUri: deviceUri },
		...overrides,
	});
	await env.ready;
	await upsertDeviceClient(env.store, env.clock, { grantTypes });
	const user = await env.auth.create(ada);
	return { ...env, user: user as { id: Id } & typeof user };
}

export const deviceParams = (
	extra: Readonly<Record<string, string | undefined>> = {},
) => ({ client_id: 'device-1', resource, scope: 'read write', ...extra });

export const pollParams = (
	deviceCode: string,
	extra: Readonly<Record<string, string | undefined>> = {},
) => ({
	grant_type: DEVICE_GRANT,
	device_code: deviceCode,
	client_id: 'device-1',
	...extra,
});
