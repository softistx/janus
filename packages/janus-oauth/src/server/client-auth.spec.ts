import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	confidentialId,
	confidentialSecret,
	query,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';

const credentials = {
	clientId: confidentialId,
	clientSecret: confidentialSecret,
};

/** An approved code for `id`, ready to exchange. */
async function codeFor(env: ReturnType<typeof setup>, id: string) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query({ client_id: id }));
	return codeOf((await env.oauth.approve(user, requestId)).redirectTo);
}

const asConfidential = (code: string) =>
	tokenRequest(code, { client_id: confidentialId });

describe('client authentication: client_secret_basic', () => {
	it('exchanges a code for a confidential client that sends its secret', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const tokens = await env.oauth.exchange(asConfidential(code), credentials);
		expect(tokens.token_type).toBe('Bearer');
	});

	it('takes the client id from the credentials when the body has none', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const body = tokenRequest(code, { client_id: undefined });
		await expect(env.oauth.exchange(body, credentials)).resolves.toBeDefined();
	});

	it('refuses a wrong secret with invalid_client, and the code is not burned', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const wrong = { ...credentials, clientSecret: 'nope' };
		expect(
			await refused(env.oauth.exchange(asConfidential(code), wrong)),
		).toMatchObject({ code: 'invalid_client', status: 401 });
		await expect(
			env.oauth.exchange(asConfidential(code), credentials),
		).resolves.toBeDefined();
	});

	it('refuses a confidential client that sends no credentials', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		expect(
			await refused(env.oauth.exchange(asConfidential(code))),
		).toMatchObject({ code: 'invalid_client' });
	});

	it('refuses credentials for a client that does not exist, as a wrong secret', async () => {
		const env = setup();
		await env.ready;
		const unknown = { clientId: 'nobody', clientSecret: 'x' };
		const error = await refused(
			env.oauth.exchange(tokenRequest('c', { client_id: undefined }), unknown),
		);
		expect(error).toMatchObject({
			code: 'invalid_client',
			message: 'client authentication failed',
		});
	});

	it('refuses a public client that sends a secret, in the header or the body', async () => {
		const env = setup();
		const code = await codeFor(env, clientId);
		const header = { clientId, clientSecret: 'secret' };
		expect(
			await refused(env.oauth.exchange(tokenRequest(code), header)),
		).toMatchObject({
			code: 'invalid_client',
		});
		const inBody = tokenRequest(code, { client_secret: 'secret' });
		expect(await refused(env.oauth.exchange(inBody))).toMatchObject({
			code: 'invalid_client',
		});
		await expect(env.oauth.exchange(tokenRequest(code))).resolves.toBeDefined();
	});

	it('refuses client_secret in the body for a confidential client too (client_secret_post is not offered)', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const body = tokenRequest(code, {
			client_id: confidentialId,
			client_secret: confidentialSecret,
		});
		expect(await refused(env.oauth.exchange(body))).toMatchObject({
			code: 'invalid_client',
		});
	});

	it('refuses a body client_id that differs from the credentials', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const body = tokenRequest(code, { client_id: clientId });
		expect(await refused(env.oauth.exchange(body, credentials))).toMatchObject({
			code: 'invalid_request',
		});
	});

	it('authenticates the refresh grant, and the revocation', async () => {
		const env = setup();
		const code = await codeFor(env, confidentialId);
		const tokens = await env.oauth.exchange(asConfidential(code), credentials);
		const refresh = {
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: confidentialId,
		};
		expect(await refused(env.oauth.exchange(refresh))).toMatchObject({
			code: 'invalid_client',
		});
		const next = await env.oauth.exchange(refresh, credentials);
		const revocation = { token: next.refresh_token, client_id: confidentialId };
		expect(await refused(env.oauth.revoke(revocation))).toMatchObject({
			code: 'invalid_client',
		});
		await env.oauth.revoke(revocation, credentials);
		expect(
			await refused(
				env.oauth.exchange(
					{ ...refresh, refresh_token: next.refresh_token },
					credentials,
				),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});
});

describe('authenticateClient', () => {
	it('answers the client without its secret hash', async () => {
		const env = setup();
		await env.ready;
		const client = await env.oauth.authenticateClient({}, credentials);
		expect(client).toEqual({
			id: confidentialId,
			name: 'Confidential client',
			redirectUris: ['https://client.example.test/callback'],
			postLogoutRedirectUris: [],
			tokenEndpointAuthMethod: 'client_secret_basic',
		});
	});

	it('refuses a public client when confidential is asked for', async () => {
		const env = setup();
		await env.ready;
		const asked = { confidential: true };
		expect(
			await refused(
				env.oauth.authenticateClient({ client_id: clientId }, null, asked),
			),
		).toMatchObject({ code: 'invalid_client' });
		expect(
			await refused(
				env.oauth.authenticateClient({ client_id: 'nobody' }, null, asked),
			),
		).toMatchObject({ code: 'invalid_client' });
	});
});
