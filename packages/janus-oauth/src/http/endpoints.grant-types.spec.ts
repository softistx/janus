import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	issuer,
	query,
	refreshOf,
	tokenRequest,
} from '../../test/flow';
import { DEVICE_GRANT } from '../store/types';
import { form, get, wire } from './endpoints.fixtures';

async function unlisted(
	grantTypes: readonly (
		| typeof DEVICE_GRANT
		| 'authorization_code'
		| 'refresh_token'
	)[],
) {
	const env = wire();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const code = codeOf((await env.oauth.approve(user, requestId)).redirectTo);
	const client = await env.store.findClient(clientId);
	if (client === null) throw new Error('the fixture client is missing');
	await env.store.upsertClient({ ...client, grantTypes });
	return { ...env, code };
}

describe('endpoints: the client grantTypes', () => {
	it('redirects an authorize request of a client without authorization_code to its redirect URI with unauthorized_client', async () => {
		const env = await unlisted([DEVICE_GRANT]);
		const response = await env.endpoints.authorize(get('/authorize', query()));
		expect(response.status).toBe(302);
		const location = new URL(response.headers.get('location') ?? '');
		expect(location.searchParams.get('error')).toBe('unauthorized_client');
		expect(location.searchParams.get('state')).toBe('xyz');
		expect(location.searchParams.get('iss')).toBe(issuer);
	});

	it('answers the token endpoint 400 unauthorized_client for the code grant, with the described reason', async () => {
		const env = await unlisted([DEVICE_GRANT]);
		const response = await env.endpoints.token(
			form(tokenRequest(env.code) as Record<string, string>),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: 'unauthorized_client',
			error_description:
				'this client is not registered for the authorization code grant',
		});
	});

	it('answers the token endpoint 400 unauthorized_client for the refresh grant', async () => {
		const env = await unlisted(['authorization_code', 'refresh_token']);
		const first = await env.oauth.exchangeCode(tokenRequest(env.code));
		const client = await env.store.findClient(clientId);
		if (client === null) throw new Error('the fixture client is missing');
		await env.store.upsertClient({
			...client,
			grantTypes: ['authorization_code'],
		});
		const response = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: refreshOf(first),
				client_id: clientId,
			}),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({
			error: 'unauthorized_client',
		});
	});

	it('omits refresh_token from the JSON body of a client without the refresh grant', async () => {
		const env = await unlisted(['authorization_code']);
		const response = await env.endpoints.token(
			form(tokenRequest(env.code) as Record<string, string>),
		);
		expect(response.status).toBe(200);
		const body = (await response.json()) as Record<string, unknown>;
		expect('refresh_token' in body).toBe(false);
		expect('access_token' in body).toBe(true);
	});
});
