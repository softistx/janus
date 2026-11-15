import type { Id } from '@softistx/janus';
import { ada, clientId, resource, setup } from '../../../test/flow';
import { DEVICE_GRANT } from './grant';

export const deviceUri = 'https://id.example.test/device';

/** A server with the device grant on, one user and a client that opted in (`device-1`), ready. */
export async function deviceSetup(
	overrides: Parameters<typeof setup>[0] = {},
	grantTypes: readonly ('authorization_code' | typeof DEVICE_GRANT)[] = [
		DEVICE_GRANT,
	],
) {
	const env = setup({
		deviceAuthorization: { verificationUri: deviceUri },
		...overrides,
	});
	await env.ready;
	await env.store.upsertClient({
		id: 'device-1',
		name: 'Device client',
		redirectUris: [],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
		grantTypes: [...grantTypes],
	});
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

export { clientId };
