import { describe, expect, it } from 'bun:test';
import {
	clientId,
	confidentialId,
	query,
	redirectUri,
	refused,
} from '../../test/flow';
import { parSetup } from './par.fixtures';

const exceptPublic = (client: { id: string }) => client.id !== clientId;

describe('authorize with a per-client pushedAuthorizationRequests.required', () => {
	it('refuses every client when required is true', async () => {
		const { oauth } = await parSetup({
			pushedAuthorizationRequests: { required: true },
		});
		expect(await refused(oauth.authorize(query()))).toMatchObject({
			code: 'invalid_request',
		});
	});

	it('lets the client the predicate exempts keep the plain flow', async () => {
		const { oauth } = await parSetup({
			pushedAuthorizationRequests: {
				required: (client) => client.id !== clientId,
			},
		});
		expect((await oauth.authorize(query())).client.id).toBe(clientId);
	});

	it('still requires it of the clients the predicate names', async () => {
		const { oauth } = await parSetup({
			pushedAuthorizationRequests: { required: exceptPublic },
		});
		expect(
			await refused(oauth.authorize(query({ client_id: confidentialId }))),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('hands the predicate the client, never its secret hash', async () => {
		const seen: object[] = [];
		const { oauth } = await parSetup({
			pushedAuthorizationRequests: {
				required: (client) => {
					seen.push(client);
					return false;
				},
			},
		});
		await oauth.authorize(query());
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({ id: clientId });
		expect(seen[0]).not.toHaveProperty('secretHash');
	});

	it("keeps the client's own requirement over an exemption", async () => {
		const { oauth } = await parSetup({
			pushedAuthorizationRequests: { required: () => false },
		});
		const { client } = await oauth.createClient({
			name: 'Strict',
			redirectUris: [redirectUri],
			requirePushedAuthorizationRequests: true,
		});
		expect(
			await refused(oauth.authorize(query({ client_id: client.id }))),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('advertises the requirement only when required is true', async () => {
		const on = await parSetup({
			pushedAuthorizationRequests: { required: true },
		});
		const fn = await parSetup({
			pushedAuthorizationRequests: { required: () => true },
		});
		expect(on.oauth.pushedAuthorizationRequests).toEqual({ required: true });
		expect(fn.oauth.pushedAuthorizationRequests).toEqual({ required: false });
	});
});
