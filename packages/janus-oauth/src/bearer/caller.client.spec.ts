import { describe, expect, it } from 'bun:test';
import { confidentialId, issuer, resource } from '../../test/flow';
import { protectedResource } from '../http/protected-resource';
import { creds, granted, request } from '../server/client-credentials.fixtures';
import { type BearerAccounts, bearerCaller } from './caller';

const mcp = protectedResource({ resource, issuer, scopes: ['read', 'write'] });
const noKeys: BearerAccounts = {
	async authenticate() {
		return null;
	},
};

async function called(clientCredentials: boolean) {
	const env = await granted();
	const { access_token } = await env.oauth.exchange(request(), creds);
	const options = { accounts: noKeys, oauth: env.oauth, resource: mcp };
	const callerOf = clientCredentials
		? bearerCaller({ ...options, clientCredentials: true })
		: bearerCaller(options);
	return callerOf(
		new Request('https://api.example.test/mcp', {
			headers: { authorization: `Bearer ${access_token}` },
		}),
	);
}

describe('bearerCaller and a client_credentials token', () => {
	it('refuses it 401 invalid_token without the opt-in', async () => {
		const caller = await called(false);
		expect(caller).toBeInstanceOf(Response);
		const response = caller as Response;
		expect(response.status).toBe(401);
		expect(await response.json()).toMatchObject({ error: 'invalid_token' });
	});

	it('answers a kind "client" caller with the opt-in: no user', async () => {
		expect(await called(true)).toEqual({
			kind: 'client',
			id: confidentialId,
			name: 'Confidential client',
			userId: null,
			clientId: confidentialId,
			scopes: ['read'],
			authorizationDetails: [],
			bound: null,
		});
	});
});
