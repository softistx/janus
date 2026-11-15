/** The device GraphQL specs' setup: the device grant on, one opted-in client, a pending user code. */

import { deviceParams, deviceUri, upsertDeviceClient } from '../../test/device';
import { type Env, graphqlSetup } from './graphql.fixtures';

type Options = Parameters<typeof graphqlSetup>[0];

/** The GraphQL setup with `deviceAuthorization` on (unless `device` is false) and the client `device-1`. */
export async function deviceGraphql(options: Options = {}, device = true) {
	const env = await graphqlSetup(options, {
		server: device
			? {
					deviceAuthorization: {
						verificationUri: deviceUri,
					},
				}
			: {},
	});
	await upsertDeviceClient(env.store, env.clock);
	return env;
}

/** A pending device authorization for `device-1`: the user code as the device shows it. */
export async function pendingUserCode(env: Env): Promise<string> {
	return (await env.oauth.authorizeDevice(deviceParams())).user_code;
}

/** The three operations the device specs send. */
export const lookup = `query ($userCode: String!) {
	oauthDeviceRequest(userCode: $userCode) {
		client { id name host } resource scopes { name label } expiresAt
	}
}`;
export const approve = `mutation ($userCode: String!, $scopes: [String!], $bound: OAuthBoundInput) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, bound: $bound)
}`;
export const deny =
	'mutation ($userCode: String!) { denyOAuthDeviceRequest(userCode: $userCode) }';
