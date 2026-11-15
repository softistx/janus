/** The device GraphQL specs' setup: the device grant on, one opted-in client, a pending user code. */

import { deviceParams } from '../server/device/device.fixtures';
import { DEVICE_GRANT } from '../server/device/grant';
import { type Env, graphqlSetup } from './graphql.fixtures';

type Options = Parameters<typeof graphqlSetup>[0];

/** The GraphQL setup with `deviceAuthorization` on (unless `device` is false) and the client `device-1`. */
export async function deviceGraphql(options: Options = {}, device = true) {
	const env = await graphqlSetup(options, {
		server: device
			? {
					deviceAuthorization: {
						verificationUri: 'https://id.example.test/device',
					},
				}
			: {},
	});
	await env.store.upsertClient({
		id: 'device-1',
		name: 'Device client',
		redirectUris: [],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
		grantTypes: [DEVICE_GRANT],
	});
	return env;
}

/** A pending device authorization for `device-1`: the user code as the device shows it. */
export async function pendingUserCode(env: Env): Promise<string> {
	return (await env.oauth.authorizeDevice(deviceParams())).user_code;
}
