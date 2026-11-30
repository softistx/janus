import { describe, expect, it } from 'bun:test';
import {
	clientId,
	confidentialId,
	confidentialSecret,
	refreshOf,
	refused,
	resource,
	tokenRequest,
} from '../../../test/flow';
import { CLIENT_CREDENTIALS_GRANT } from '../../store/types';
import { creds, openResources, request } from '../client-credentials.fixtures';
import { dpopOf, dpopSetup, holder } from './endpoint-proof.fixtures';

const exceptPublic = {
	required: (client: { id: string }) => client.id !== clientId,
};

const refresh = (token: string) => ({
	grant_type: 'refresh_token',
	refresh_token: token,
	client_id: clientId,
});

describe('token endpoint with a per-client dpop.required', () => {
	it('refuses every client when required is true', async () => {
		const env = await dpopSetup({}, { required: true });
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(await env.newCode()), null),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('lets the exempted client exchange a code and refresh without a proof', async () => {
		const env = await dpopSetup({}, exceptPublic);
		const first = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
		);
		expect(first.token_type).toBe('Bearer');
		const next = await env.oauth.exchange(refresh(refreshOf(first)), null);
		expect(next.token_type).toBe('Bearer');
	});

	it('still requires a proof of the clients the predicate names', async () => {
		const env = await dpopSetup(
			{},
			{ required: (c: { id: string }) => c.id === confidentialId },
		);
		const credentials = {
			clientId: confidentialId,
			clientSecret: confidentialSecret,
		};
		const code = await env.newCode({ client_id: confidentialId });
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code, { client_id: confidentialId }),
					credentials,
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it("keeps the client's own dpopBoundAccessTokens over an exemption", async () => {
		const env = await dpopSetup({}, { required: () => false });
		const client = await env.store.findClient(clientId);
		if (client === null) throw new Error('the spec client is missing');
		await env.store.upsertClient({ ...client, dpopBoundAccessTokens: true });
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(await env.newCode()), null),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('still accepts a proof from an exempted client', async () => {
		const env = await dpopSetup({}, exceptPublic);
		const answer = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(answer.token_type).toBe('DPoP');
	});

	it('exempts a client on the client_credentials grant', async () => {
		const env = await dpopSetup(
			{
				clientCredentials: true,
				resources: openResources,
				defaultResource: resource,
			},
			{ required: (c: { id: string }) => c.id !== confidentialId },
		);
		const client = await env.store.findClient(confidentialId);
		if (client === null) throw new Error('fixture client missing');
		await env.store.upsertClient({
			...client,
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
			allowedScopes: ['read'],
			defaultScopes: ['read'],
		});
		expect((await env.oauth.exchange(request(), creds)).token_type).toBe(
			'Bearer',
		);
		const required = await dpopSetup(
			{
				clientCredentials: true,
				resources: openResources,
				defaultResource: resource,
			},
			{ required: true },
		);
		const strict = await required.store.findClient(confidentialId);
		if (strict === null) throw new Error('fixture client missing');
		await required.store.upsertClient({
			...strict,
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
			allowedScopes: ['read'],
			defaultScopes: ['read'],
		});
		expect(
			await refused(required.oauth.exchange(request(), creds)),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		const key = await holder(required.clock.now());
		expect(
			(
				await required.oauth.exchange(
					request(),
					creds,
					dpopOf(await key.sign()),
				)
			).token_type,
		).toBe('DPoP');
	});
});
