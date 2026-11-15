import { deviceSetup, upsertDeviceClient } from '../../test/device';
import { confidentialId, confidentialSecret, issuer } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { createOAuthEndpoints } from './endpoints';

/** A server with the device grant on, its endpoints, a confidential client that opted in, and the errors `onError` saw. */
export async function deviceWire() {
	const env = await deviceSetup();
	const errors: string[] = [];
	const endpoints = createOAuthEndpoints(env.oauth, {
		consentUrl: '/consent',
		onError: (error) => errors.push(`${error.code}: ${error.message}`),
	});
	await upsertDeviceClient(env.store, env.clock, {
		id: confidentialId,
		name: 'Confidential device client',
		tokenEndpointAuthMethod: 'client_secret_basic',
		secretHash: hashOAuthSecret(confidentialSecret),
	});
	const post = (
		path: string,
		body: Record<string, string | undefined>,
		headers: Record<string, string> = {},
	) =>
		new Request(`${issuer}${path}`, {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				...headers,
			},
			body: new URLSearchParams(
				Object.entries(body).filter(
					(entry): entry is [string, string] => entry[1] !== undefined,
				),
			),
		});
	return { ...env, endpoints, post, errors };
}
